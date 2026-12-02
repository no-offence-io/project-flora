import { COUNTRY_CODES } from "../data/country-codes";

/*
 * Countries as the shop's owner types them ("USA", "UK", "Norge") and as the checkout lists them
 * ("United States", "United Kingdom", "Norway"): one name per country, so a zone written "UK" is the
 * same country as "United Kingdom" chosen in the checkout. Pure, unit-tested (countries.test.ts),
 * shared by the dashboard, the checkout and the server.
 */

/** Every country and territory the checkout can offer, in English, A to Z. */
export const ALL_COUNTRIES: string[] = COUNTRY_CODES.map((c) => c.name);

const squash = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .trim()
    .toLowerCase()
    .replace(/^the\s+/, "")
    .replace(/[.]/g, "")
    .replace(/\s+/g, " ");

/** Other names a country goes by, in English and Norwegian, by its ISO code. */
const ALIASES: Record<string, string[]> = {
  US: ["usa", "us", "united states of america", "america", "amerika", "the us"],
  GB: ["uk", "great britain", "britain", "england", "scotland", "wales", "northern ireland", "storbritannia", "skottland"],
  NO: ["norge", "noreg"],
  SE: ["sverige"],
  DK: ["danmark"],
  DE: ["tyskland", "deutschland"],
  FR: ["frankrike"],
  ES: ["spania"],
  IT: ["italia"],
  NL: ["nederland", "holland", "the netherlands"],
  BE: ["belgia"],
  CH: ["sveits"],
  AT: ["osterrike", "østerrike"],
  IS: ["island"],
  IE: ["irland"],
  PL: ["polen"],
  GR: ["hellas"],
  CZ: ["czech republic", "tsjekkia"],
  HU: ["ungarn"],
  HR: ["kroatia"],
  EE: ["estland"],
  LT: ["litauen"],
  UA: ["ukraina"],
  RU: ["russland"],
  TR: ["turkey", "tyrkia", "turkiye"],
  CN: ["kina"],
  KR: ["korea", "sor-korea", "sør-korea"],
  NZ: ["ny-zealand", "new zealand"],
  FO: ["faeroe islands", "faroes", "faeroyene", "færøyene"],
  GL: ["gronland", "grønland"],
  HK: ["hongkong"],
  AE: ["uae", "de forente arabiske emirater"],
  CI: ["ivory coast", "elfenbenskysten"],
  CV: ["cabo verde", "kapp verde"],
  SZ: ["swaziland"],
  MK: ["macedonia", "nord-makedonia"],
  MM: ["burma"],
  VA: ["vatican", "holy see"],
  CD: ["democratic republic of the congo", "drc"],
};

const BY_NAME = new Map<string, string>();
for (const c of COUNTRY_CODES) {
  BY_NAME.set(squash(c.name), c.name);
  BY_NAME.set(c.iso.toLowerCase(), c.name);
}
for (const [iso, names] of Object.entries(ALIASES)) {
  const name = COUNTRY_CODES.find((c) => c.iso === iso)?.name;
  if (name) for (const n of names) BY_NAME.set(squash(n), name);
}

/** The checkout's name for a country however it is written ("uk" → "United Kingdom"), or null when it is no country we know. */
export function canonicalCountry(name: string | null | undefined): string | null {
  if (!name) return null;
  return BY_NAME.get(squash(name)) ?? null;
}

/** Whether two ways of writing a country mean the same country. */
export function sameCountryName(a: string, b: string): boolean {
  if (squash(a) === squash(b)) return true;
  const ca = canonicalCountry(a);
  return ca !== null && ca === canonicalCountry(b);
}

/** A typed list ("Norway, USA\nUK") as separate names, each once, as typed. */
export function splitCountries(text: string): string[] {
  const out: string[] = [];
  for (const raw of text.split(/[,\n;]/)) {
    const c = raw.trim().replace(/\s+/g, " ").slice(0, 60);
    if (c && !out.some((o) => sameCountryName(o, c))) out.push(c);
  }
  return out;
}

/**
 * The countries the checkout offers. With `everywhere`, every country except the ones in `except`;
 * otherwise the ones in `listed`, or the built-in few when that is empty. Countries in a zone are
 * always offered (a zone priced for a country nobody can choose would be a mistake), unless they
 * are excepted, which the dashboard does not let happen.
 */
export function countriesOffered(input: { everywhere: boolean; listed: string[]; except: string[]; zoneCountries: string[]; fallback: string[] }): string[] {
  const out: string[] = [];
  const add = (c: string) => {
    if (!out.some((o) => sameCountryName(o, c))) out.push(c);
  };
  if (input.everywhere) {
    for (const c of ALL_COUNTRIES) if (!input.except.some((x) => sameCountryName(x, c))) add(c);
    // A zone country the built-in list does not know (a typo, or a place it lacks) is still offered as written.
    for (const c of input.zoneCountries) if (!input.except.some((x) => sameCountryName(x, c))) add(canonicalCountry(c) ?? c);
    return out;
  }
  for (const c of input.listed.length ? input.listed : input.fallback) add(c);
  for (const c of input.zoneCountries) add(c);
  return out;
}
