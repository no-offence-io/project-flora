/*
 * Parts of a country that can have shipping prices of their own: for now the states of the United
 * States, where sending a parcel to Hawaii costs several times what it costs to Los Angeles. A
 * shipping zone can hold whole countries and single states; a state in a zone of its own takes that
 * zone's prices, and the rest of the country keeps the country's (lib/pricing.ts).
 *
 * The checkout asks for the state when the country has states, and checks the ZIP code against the
 * two states a wrong choice would make cheaper by a lot (Hawaii, Alaska). Pure, so it is unit-tested
 * (regions.test.ts) and shared by the checkout form, the server and the dashboard.
 */

import { sameCountryName } from "./countries";

export type Region = { code: string; name: string };

/** The 50 states and Washington, D.C., by their postal codes. */
export const US_STATES: Region[] = [
  ["AL", "Alabama"], ["AK", "Alaska"], ["AZ", "Arizona"], ["AR", "Arkansas"], ["CA", "California"], ["CO", "Colorado"], ["CT", "Connecticut"],
  ["DE", "Delaware"], ["DC", "District of Columbia"], ["FL", "Florida"], ["GA", "Georgia"], ["HI", "Hawaii"], ["ID", "Idaho"], ["IL", "Illinois"],
  ["IN", "Indiana"], ["IA", "Iowa"], ["KS", "Kansas"], ["KY", "Kentucky"], ["LA", "Louisiana"], ["ME", "Maine"], ["MD", "Maryland"],
  ["MA", "Massachusetts"], ["MI", "Michigan"], ["MN", "Minnesota"], ["MS", "Mississippi"], ["MO", "Missouri"], ["MT", "Montana"], ["NE", "Nebraska"],
  ["NV", "Nevada"], ["NH", "New Hampshire"], ["NJ", "New Jersey"], ["NM", "New Mexico"], ["NY", "New York"], ["NC", "North Carolina"], ["ND", "North Dakota"],
  ["OH", "Ohio"], ["OK", "Oklahoma"], ["OR", "Oregon"], ["PA", "Pennsylvania"], ["RI", "Rhode Island"], ["SC", "South Carolina"], ["SD", "South Dakota"],
  ["TN", "Tennessee"], ["TX", "Texas"], ["UT", "Utah"], ["VT", "Vermont"], ["VA", "Virginia"], ["WA", "Washington"], ["WV", "West Virginia"],
  ["WI", "Wisconsin"], ["WY", "Wyoming"],
].map(([code, name]) => ({ code, name }));

/** Countries with regions, by the country code a stored region starts with ("US-HI"). */
const COUNTRIES: Record<string, { name: string; aliases: string[]; regions: Region[]; label: { en: string; no: string } }> = {
  US: { name: "United States", aliases: ["united states", "usa", "us", "u.s.", "u.s.a.", "united states of america", "america"], regions: US_STATES, label: { en: "State", no: "Delstat" } },
};

const squash = (s: string) => s.trim().toLowerCase().replace(/\s+/g, " ");

/** The code of a country that has regions ("US"), from the name it goes by in the shop ("USA", "United States"…). */
export function regionCountry(country: string | null | undefined): string | null {
  if (!country) return null;
  const c = squash(country);
  return Object.entries(COUNTRIES).find(([, v]) => v.aliases.includes(c))?.[0] ?? null;
}

/** The regions a country has, or none. */
export function regionsOf(country: string | null | undefined): Region[] {
  const code = regionCountry(country);
  return code ? COUNTRIES[code].regions : [];
}

/** What a region is called in a form: "State" in the United States. */
export function regionLabel(country: string | null | undefined, lang: "en" | "no" = "en"): string {
  const code = regionCountry(country);
  return code ? COUNTRIES[code].label[lang] : "";
}

/** The stored form of a region: "US-HI". Null when the country has no regions or the region is not one of them. */
export function regionKey(country: string | null | undefined, region: string | null | undefined): string | null {
  const code = regionCountry(country);
  if (!code || !region) return null;
  const r = region.trim().toUpperCase();
  return COUNTRIES[code].regions.some((x) => x.code === r) ? `${code}-${r}` : null;
}

/** "US-HI" → { country: "United States", name: "Hawaii" }; null for anything else. */
export function regionByKey(key: string): { country: string; countryCode: string; code: string; name: string } | null {
  const [countryCode, code] = key.split("-");
  const c = COUNTRIES[countryCode];
  const r = c?.regions.find((x) => x.code === code);
  return c && r ? { country: c.name, countryCode, code: r.code, name: r.name } : null;
}

/** Every stored region key there is, for checking what the dashboard posts. */
export const ALL_REGION_KEYS = new Set(Object.entries(COUNTRIES).flatMap(([cc, c]) => c.regions.map((r) => `${cc}-${r.code}`)));

/** The name a country with regions goes by in the shop's own data ("United States"), so "USA" in a zone and "United States" in the checkout are the same country. */
export function sameCountry(a: string, b: string): boolean {
  if (squash(a) === squash(b)) return true;
  const ca = regionCountry(a);
  if (ca !== null && ca === regionCountry(b)) return true;
  // "UK" and "United Kingdom", "Norge" and "Norway" (lib/countries.ts).
  return sameCountryName(a, b);
}

/**
 * What is wrong with a region and postcode for a country, as a key of the shop's dictionary, or null.
 * A country with regions needs one of them. In the United States the ZIP code is five digits (or
 * ZIP+4), and Hawaii's and Alaska's ZIP codes (967–968, 995–999) must go with Hawaii and Alaska and
 * no other state: shipping there costs far more, so the cheaper state must not be the one chosen.
 */
export function regionProblem(country: string | null | undefined, region: string | null | undefined, postcode: string | null | undefined): "err.chooseState" | "err.zipFormat" | "err.zipState" | null {
  const code = regionCountry(country);
  if (!code) return null;
  const key = regionKey(country, region);
  if (!key) return "err.chooseState";
  if (code !== "US") return null;
  const zip = (postcode ?? "").trim();
  if (!/^\d{5}(-?\d{4})?$/.test(zip)) return "err.zipFormat";
  const three = Number(zip.slice(0, 3));
  const zipState = three >= 967 && three <= 968 ? "HI" : three >= 995 && three <= 999 ? "AK" : null;
  const state = key.slice(3);
  if (zipState && zipState !== state) return "err.zipState";
  if (!zipState && (state === "HI" || state === "AK")) return "err.zipState";
  return null;
}
