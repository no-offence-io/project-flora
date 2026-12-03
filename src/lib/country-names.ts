import { COUNTRY_CODES } from "@/data/country-codes";
import { COUNTRY_NAMES_NO } from "@/data/country-names-no";
import { canonicalCountry } from "./countries";
import type { Lang } from "./language-shared";

/*
 * What a country is called in the shop's language. The checkout's values stay English whatever is
 * shown (shipping zones match them by name); this is only the label. "USA" or "UK" typed in the
 * dashboard is found by the country it means.
 */
const ISO_BY_NAME = new Map(COUNTRY_CODES.map((c) => [c.name, c.iso]));

export function countryName(lang: Lang, english: string): string {
  if (lang !== "no") return english;
  const iso = ISO_BY_NAME.get(english) ?? ISO_BY_NAME.get(canonicalCountry(english) ?? "");
  return (iso && COUNTRY_NAMES_NO[iso]) || english;
}

/** By ISO code, for lists that have it (the phone prefix picker). */
export const countryNameByIso = (lang: Lang, iso: string, english: string): string => (lang === "no" ? COUNTRY_NAMES_NO[iso] || english : english);

/** A to Z as the language reads it: "Tyskland" sits under T on the Norwegian shop, not under G. */
export const byCountryName = (lang: Lang) => (a: string, b: string) => countryName(lang, a).localeCompare(countryName(lang, b), lang === "no" ? "nb" : "en");
