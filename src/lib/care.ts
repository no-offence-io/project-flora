import { translator } from "./i18n";

/*
 * The care instructions a piece can carry: a list of lines, each a symbol and a text. Ida builds
 * the list for each product (Dashboard → Products → a product → Care): add a line, pick its symbol
 * from all of them, write what it should say. A leather bag is not washed at 30°.
 *
 * Every symbol has standard words in both languages (i18n.ts, `care.<id>`). A line whose text is
 * left as those words stores no text and follows them, so it reads right in the Norwegian shop
 * without her translating it; a line she rewrites says what she wrote. "dot" is a line without a
 * symbol: it has no standard words and is only shown when something is written.
 *
 * A product saved before there was a list has none and shows the four the shop began with, so
 * nothing changes until she changes it. An empty list means "show none". The symbols are drawn in
 * components/care-icons.
 */
export const CARE_LINES = ["wash30", "iron", "noBleach", "noTumble", "handWash", "noWash", "lineDry", "noIron", "dryClean", "wipe"] as const;
export type CareId = (typeof CARE_LINES)[number];

/** A line without a symbol, drawn with a dot. */
export const NO_SYMBOL = "dot";
export type CareIconId = CareId | typeof NO_SYMBOL;

/** What every piece carried before the list existed, and what a new product starts with. */
export const STANDARD_CARE: readonly CareId[] = ["wash30", "iron", "noBleach", "noTumble"];

/** How many lines a product can have, and how long one can be: they sit in a narrow column. */
export const MAX_CARE_ROWS = 12;
export const MAX_CARE_LENGTH = 90;

/** One line as the shop shows it: `text` is empty where the symbol's standard words apply. */
export type CareRow = { icon: CareIconId; text: string };

const known = new Set<string>(CARE_LINES);

/** The symbol as the dashboard posted it or as it was stored; anything unknown is a line without a symbol. */
export const cleanCareIcon = (value: unknown): CareIconId => (typeof value === "string" && known.has(value.trim()) ? (value.trim() as CareId) : NO_SYMBOL);

/** One line of text: no line breaks, no runs of spaces, not longer than the column takes. */
export const tidyCareText = (value: unknown): string => (typeof value === "string" ? value.replace(/\s+/g, " ").trim().slice(0, MAX_CARE_LENGTH) : "");

/** The standard words for a symbol; none for a line without one. */
export const standardCareWords = (icon: CareIconId, lang: "en" | "no"): string => (icon === NO_SYMBOL ? "" : translator(lang)(`care.${icon}`));

/**
 * The text to keep for a line, from what the two boxes hold. Text that only repeats the symbol's
 * standard words is not kept: the line then follows those words in both languages. Returns null
 * for a line with nothing to show (no symbol and no text).
 */
export function careTextToKeep(icon: CareIconId, en: unknown, no: unknown): { en?: string; no?: string } | null {
  const [english, norwegian] = [tidyCareText(en), tidyCareText(no)];
  if (icon === NO_SYMBOL) return english || norwegian ? { ...(english ? { en: english } : {}), ...(norwegian ? { no: norwegian } : {}) } : null;
  const standardEnglish = !english || english === standardCareWords(icon, "en");
  const standardNorwegian = !norwegian || norwegian === standardCareWords(icon, "no");
  // Her own English with no Norwegian shows the English in the Norwegian shop, as everywhere else.
  return { ...(standardEnglish ? {} : { en: english }), ...(standardNorwegian ? {} : { no: norwegian }) };
}

/** A product's care lines: what was stored, or the standard four when nothing ever was. */
export function careRowsOf(stored: unknown): CareRow[] {
  if (!Array.isArray(stored)) return STANDARD_CARE.map((icon) => ({ icon, text: "" }));
  const rows: CareRow[] = [];
  for (const raw of stored) {
    if (!raw || typeof raw !== "object") continue;
    const icon = cleanCareIcon((raw as { icon?: unknown }).icon);
    const text = tidyCareText((raw as { text?: unknown }).text);
    if (icon === NO_SYMBOL && !text) continue;
    rows.push({ icon, text });
    if (rows.length === MAX_CARE_ROWS) break;
  }
  return rows;
}

/** Whether these are exactly the four the shop began with, in their standard words. */
export const isStandardCare = (rows: readonly CareRow[]): boolean => rows.length === STANDARD_CARE.length && STANDARD_CARE.every((id, i) => rows[i].icon === id && !rows[i].text);
