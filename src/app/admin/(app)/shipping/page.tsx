import Link from "next/link";
import { saveShipping } from "./actions";
import SafeForm from "@/components/admin/safe-form";
import ShippingEditor from "@/components/admin/shipping-editor";
import ShowWhen from "@/components/admin/show-when";
import { Button, Card, Heading, Labelled, Muted, Subheading, Textarea } from "@/components/admin/ui";
import { getText, type LocalizedString } from "@/lib/admin/localized";
import { adminClient } from "@/lib/admin/sanity";
import { requireAdmin } from "@/lib/admin/session";
import { cleanBands } from "@/lib/shipping-rates";

const CHOICE = "flex min-h-[44px] flex-1 cursor-pointer items-center gap-[10px] border border-black/20 px-[12px] py-[8px] font-gotham text-paragraph transition-colors has-[:checked]:border-black";

type Stored = {
  shippingOre?: number | null;
  freeShippingFromOre?: number | null;
  shippingRates?: unknown;
  shippingZones?: { _key: string; name?: string; countries?: string[]; regions?: string[]; shippingOre?: number | null; freeShippingFromOre?: number | null; rates?: unknown }[] | null;
  shipsTo?: string[] | null;
  shipsEverywhere?: boolean | null;
  shipsExcept?: string[] | null;
};

/** What shipping costs, by country and by weight, and which countries the checkout offers. */
export default async function ShippingPage({ searchParams }: { searchParams: Promise<{ saved?: string; error?: string }> }) {
  await requireAdmin();
  const { saved, error } = await searchParams;
  const client = adminClient();
  const [s, unweighed] = await Promise.all([
    client.fetch<Stored | null>(`*[_id == "siteSettings"][0]{ shippingOre, freeShippingFromOre, shippingRates, shippingZones, shipsTo, shipsEverywhere, shipsExcept }`),
    client.fetch<{ _id: string; name?: LocalizedString }[]>(`*[_type == "product" && visible != false && !(_id in path("drafts.**")) && digital != true && !(coalesce(weightGrams, 0) > 0)] | order(name[_key == "en"][0].value asc){ _id, name }`),
  ]);
  const zones = (s?.shippingZones ?? []).map((z) => ({ key: z._key, name: z.name ?? "", countries: z.countries ?? [], regions: z.regions ?? [], shippingOre: z.shippingOre ?? null, freeShippingFromOre: z.freeShippingFromOre ?? null, rates: cleanBands(z.rates) }));
  const rest = { shippingOre: s?.shippingOre ?? null, freeShippingFromOre: s?.freeShippingFromOre ?? null, rates: cleanBands(s?.shippingRates) };
  const everywhere = s?.shipsEverywhere === true;
  const byWeight = rest.rates.length > 0 || zones.some((z) => z.rates.length > 0);
  // Keyed by what is stored, so the editor starts afresh from the saved state after each save.
  const version = JSON.stringify([zones, rest, everywhere, s?.shipsExcept ?? [], s?.shipsTo ?? []]);

  return (
    <>
      <div className="flex flex-col gap-[12px]">
        <Heading>Shipping</Heading>
        <Muted>What a parcel costs to send, by country. A zone is a country or a group of countries with the same prices: one price for every parcel, or prices by weight. A zone can also be single US states (Hawaii, Alaska…): those then cost what their zone says, and the rest of the USA what the USA&apos;s zone says. The weight of a parcel is the weights of the products in it added up; each product&apos;s weight is set on the product.</Muted>
        {saved && <Muted>Saved. The checkout uses the new prices from now on.</Muted>}
        {error && (
          <p className="m-0 font-gotham text-paragraph text-[#b00020]" role="alert">
            {error}
          </p>
        )}
        {byWeight && unweighed.length > 0 && (
          <p className="m-0 border border-black/25 p-[12px] font-gotham text-paragraph text-black" role="status">
            {unweighed.length === 1 ? "One product in the shop has" : `${unweighed.length} products in the shop have`} no weight yet, and count as weighing nothing:{" "}
            {unweighed.slice(0, 8).map((p, i) => (
              <span key={p._id}>
                {i > 0 && ", "}
                <Link href={`/admin/products/${p._id}`} className="underline hover:opacity-60">
                  {getText(p.name, "en") || "Untitled"}
                </Link>
              </span>
            ))}
            {unweighed.length > 8 && ` and ${unweighed.length - 8} more`}.
          </p>
        )}
      </div>
      <SafeForm action={saveShipping} className="flex flex-col gap-[24px] md:max-w-[860px]" key={version}>
        <Card>
          <Subheading>Prices</Subheading>
          <div className="h-px w-full bg-black/25" />
          <ShippingEditor zones={zones} rest={rest} />
        </Card>
        <Card>
          <Subheading>Countries we ship to</Subheading>
          <div className="h-px w-full bg-black/25" />
          <div role="radiogroup" aria-label="Which countries the checkout offers" className="flex flex-col gap-[8px] sm:flex-row">
            <label className={CHOICE}>
              <input type="radio" name="shipsMode" value="all" defaultChecked={everywhere} className="h-[18px] w-[18px] accent-black" />
              Every country
            </label>
            <label className={CHOICE}>
              <input type="radio" name="shipsMode" value="listed" defaultChecked={!everywhere} className="h-[18px] w-[18px] accent-black" />
              Only the countries I list
            </label>
          </div>
          <ShowWhen field="shipsMode" values={["all"]} initial={everywhere}>
            <Labelled label="Except (optional)" hint="Countries you never send to, one per line or separated by commas. Every other country in the world can be chosen in the checkout: the ones in a zone above pay that zone's price, all the others what Everywhere else says.">
              <Textarea name="shipsExcept" rows={3} defaultValue={(s?.shipsExcept ?? []).join("\n")} />
            </Labelled>
          </ShowWhen>
          <ShowWhen field="shipsMode" values={["listed"]} initial={!everywhere}>
            <Labelled label="Countries offered in the checkout" hint="One per line or separated by commas, in English. The countries in the zones above are added by themselves. Leave empty for Norway, Sweden, Denmark, Finland, Germany and the United Kingdom.">
              <Textarea name="shipsTo" rows={4} defaultValue={(s?.shipsTo ?? []).join("\n")} />
            </Labelled>
          </ShowWhen>
        </Card>
        <div className="md:max-w-[320px]">
          <Button>Save</Button>
        </div>
      </SafeForm>
    </>
  );
}
