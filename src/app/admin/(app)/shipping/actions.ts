"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { adminClient } from "@/lib/admin/sanity";
import { requireAdmin } from "@/lib/admin/session";
import { checkBands, kronerFrom, type WeightBand } from "@/lib/shipping-rates";
import { ALL_REGION_KEYS, regionByKey, regionCountry, sameCountry } from "@/lib/regions";
import { canonicalCountry, splitCountries } from "@/lib/countries";

/**
 * Saves what shipping costs: the zones, each with one price or rows by weight, and everywhere else.
 * Only the shipping fields of the settings document are touched, so nothing else there (the shop's
 * open/closed switch above all) can change from this page. Anything wrong comes back as a sentence
 * and nothing is saved.
 */
export async function saveShipping(formData: FormData) {
  await requireAdmin();
  const fail = (message: string): never => redirect(`/admin/shipping?error=${encodeURIComponent(`${message} Nothing was saved.`)}`);
  const text = (k: string) => String(formData.get(k) ?? "").slice(0, 2000);
  const list = (k: string) => formData.getAll(k).map((v) => String(v).slice(0, 40));
  const price = (k: string, what: string, required: boolean): number | null => {
    const ore = kronerFrom(text(k));
    if (ore === undefined) fail(`${what}: "${text(k).trim()}" is not an amount. Write it in kroner, e.g. 89.`);
    if (ore === null && required) fail(`${what} needs a price.`);
    return ore ?? null;
  };
  /** One price, or rows by weight; with rows, the one price kept is the lightest row's, in case the rows are ever taken away. */
  const pricing = (mode: string, flatKey: string, upToKey: string, rateKey: string, where: string): { shippingOre: number; rates: WeightBand[] } => {
    if (mode !== "weight") return { shippingOre: price(flatKey, where, true)!, rates: [] };
    const upTo = list(upToKey);
    const rates = list(rateKey);
    const checked = checkBands(upTo.map((u, j) => ({ upTo: u, price: rates[j] ?? "" })), where);
    if ("error" in checked) return fail(checked.error);
    if (!checked.bands.length) fail(`${where}: add at least one row by weight, or choose One price for every parcel.`);
    return { shippingOre: checked.bands[0].shippingOre, rates: checked.bands };
  };

  const zones: Record<string, unknown>[] = [];
  const seen: { country: string; zone: string }[] = [];
  const seenRegions = new Map<string, string>();
  const count = Math.min(Number(formData.get("zoneCount")) || 0, 40);
  for (let i = 0; i < count; i++) {
    const name = text(`zoneName_${i}`).trim().slice(0, 60);
    const countries = [...new Set(text(`zoneCountries_${i}`).split(/[,\n;]/).map((c) => c.trim().replace(/\s+/g, " ")).filter(Boolean))].slice(0, 80);
    // Single states ticked (lib/regions.ts): only ones that exist, each once.
    const regions = [...new Set(formData.getAll(`zoneRegions_${i}`).map(String).filter((r) => ALL_REGION_KEYS.has(r)))].sort();
    const where = name || `Zone ${i + 1}`;
    if (!name && !countries.length && !regions.length) continue;
    if (!name) fail(`${where} needs a name.`);
    if (!countries.length && !regions.length) fail(`${where} needs at least one country, or a state ticked.`);
    for (const c of countries) {
      // "USA" and "United States" are the same country.
      const other = seen.find((x) => sameCountry(x.country, c));
      if (other) fail(`${c} is in two zones, ${other.zone} and ${name}. Put it in one of them.`);
      seen.push({ country: c, zone: name });
    }
    for (const r of regions) {
      const other = seenRegions.get(r);
      if (other) fail(`${regionByKey(r)?.name ?? r} is ticked in two zones, ${other} and ${name}. Tick it in one of them.`);
      seenRegions.set(r, name);
    }
    const { shippingOre, rates } = pricing(text(`zoneMode_${i}`), `zonePrice_${i}`, `zone${i}UpTo`, `zone${i}Rate`, where);
    zones.push({
      _key: text(`zoneKey_${i}`).replace(/[^A-Za-z0-9_-]/g, "").slice(0, 40) || `zn${Date.now().toString(36)}${i}`,
      _type: "shippingZone",
      name,
      countries,
      regions,
      shippingOre,
      freeShippingFromOre: price(`zoneFreeFrom_${i}`, `${where}, free shipping from`, false),
      rates: rates.map((b, j) => ({ _key: `b${j}`, _type: "weightBand", ...b })),
    });
  }
  const rest = pricing(text("restMode"), "shipping", "restUpTo", "restRate", "Everywhere else");
  const freeFrom = price("freeShippingFrom", "Everywhere else, free shipping from", false);
  // Every country, or only the ones listed. With every country, "Except" names the ones never sent to:
  // each must be a country we know, and none may be in a zone (a zone's price for a country nobody can choose).
  const everywhere = text("shipsMode") === "all";
  const except: string[] = [];
  for (const x of splitCountries(text("shipsExcept"))) {
    const known = canonicalCountry(x);
    if (!known) fail(`"${x}" under Except is not a country we know. Write it in English, e.g. Germany.`);
    const zone = zones.find((z) => (z.countries as string[]).some((c) => sameCountry(c, known!)) || (z.regions as string[]).some((r) => sameCountry(regionByKey(r)?.country ?? "", known!)));
    if (zone) fail(`${known} is in the zone ${zone.name as string} and under Except. Take it out of one of them.`);
    except.push(known!);
  }
  // Every country in a zone is offered in the checkout too, so a zone can never point at a country nobody can choose.
  const typed = splitCountries(text("shipsTo"));
  const listed = [...typed, ...zones.flatMap((z) => z.countries as string[])];
  // A state in a zone needs its country in the checkout too, under the name the shop already uses for it ("USA").
  for (const r of zones.flatMap((z) => z.regions as string[])) {
    const place = regionByKey(r);
    if (place && !listed.some((c) => regionCountry(c) === place.countryCode)) listed.push(place.country);
  }
  const shipsTo = [...new Map(listed.map((c) => [c.toLowerCase(), c])).values()].slice(0, 200);

  const client = adminClient();
  await client.createIfNotExists({ _id: "siteSettings", _type: "siteSettings" });
  await client
    .patch("siteSettings")
    .set({ shippingZones: zones, shippingOre: rest.shippingOre, shippingRates: rest.rates.map((b, j) => ({ _key: `b${j}`, _type: "weightBand", ...b })), freeShippingFromOre: freeFrom, shipsTo, shipsEverywhere: everywhere, shipsExcept: except })
    .commit({ autoGenerateArrayKeys: false });
  revalidatePath("/admin/shipping");
  redirect("/admin/shipping?saved=1");
}
