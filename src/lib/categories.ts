/*
 * The shop's product categories: what they are called in each language, and in which order the
 * shop lists them. They are the owner's to add to, rename and reorder (Dashboard → Categories), kept
 * on the settings document. Pure, so the rules are tested on their own; no server code in here, so
 * the shop's filter and the dashboard's editor both use it.
 *
 * A category has an id that never changes and a name in each language. A product stores the id, so
 * renaming a category renames it on every product at once and nothing has to be moved. The five the
 * shop started with keep their old names as ids ("Tops"), which is what the products already hold.
 */
export type Category = { id: string; en: string; no: string };

export const DEFAULT_CATEGORIES: Category[] = [
  { id: "Tops", en: "Tops", no: "Topper" },
  { id: "Skirts", en: "Skirts", no: "Skjørt" },
  { id: "Pants", en: "Pants", no: "Bukser" },
  { id: "Sets", en: "Sets", no: "Sett" },
  { id: "Accessories", en: "Accessories", no: "Tilbehør" },
];

export const MAX_CATEGORIES = 30;
const MAX_NAME = 40;

type Stored = { id?: unknown; name?: unknown };
const textIn = (name: unknown, lang: string): string => {
  const entry = Array.isArray(name) ? (name as { _key?: unknown; value?: unknown }[]).find((n) => n?._key === lang) : undefined;
  return typeof entry?.value === "string" ? entry.value.trim() : "";
};

/** From what the settings document holds. Nothing saved yet, or nothing usable, means the five the shop started with. */
export function parseCategories(raw: unknown): Category[] {
  if (!Array.isArray(raw)) return DEFAULT_CATEGORIES;
  const seen = new Set<string>();
  const out: Category[] = [];
  for (const item of raw as Stored[]) {
    const id = typeof item?.id === "string" ? item.id.trim() : "";
    const en = textIn(item?.name, "en");
    if (!id || !en || seen.has(id)) continue;
    seen.add(id);
    out.push({ id, en, no: textIn(item?.name, "no") });
  }
  return out.length ? out : DEFAULT_CATEGORIES;
}

/** As the settings document stores them. */
export function toStored(categories: Category[]) {
  const text = (lang: string, value: string) => ({ _key: lang, _type: "internationalizedArrayStringValue", value });
  return categories.map((c) => ({ _key: c.id.replace(/[^A-Za-z0-9_-]/g, "-"), _type: "category", id: c.id, name: [text("en", c.en), ...(c.no ? [text("no", c.no)] : [])] }));
}

/** The name a visitor sees. Norwegian falls back to English only if someone left it empty, which saving does not allow. */
export const categoryLabel = (c: Category, lang: "en" | "no") => (lang === "no" && c.no ? c.no : c.en);

/** The name for a category id that is no longer in the list (a product left behind): the id itself, which was once its name. */
export const labelFor = (categories: Category[], id: string | undefined | null, lang: "en" | "no" = "en") => {
  const found = categories.find((c) => c.id === id);
  return found ? categoryLabel(found, lang) : (id ?? "");
};

/** An id for a new category, made from its English name: letters, digits and dashes, and not one already taken. */
export function newCategoryId(en: string, taken: Iterable<string>): string {
  const used = new Set([...taken].map((t) => t.toLowerCase()));
  const base =
    en
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .replace(/[æÆ]/g, "ae")
      .replace(/[øØ]/g, "o")
      .replace(/[åÅ]/g, "a")
      .replace(/[^A-Za-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 32) || "Category";
  let id = base;
  for (let n = 2; used.has(id.toLowerCase()); n++) id = `${base}-${n}`;
  return id;
}

export type CategoryRow = { id: string; en: string; no: string };

/**
 * The list as the dashboard posted it, checked. `inUse` is how many products each category has;
 * `existing` is what was stored before. Returns the list to store, or the sentence to show.
 *
 * The rules: at least one category; every category has a name in both languages, so neither shop
 * shows a name in the other language; no two share a name; a category that products are in cannot
 * be removed until they have been moved. A row left entirely empty is simply dropped.
 */
export function checkCategories(rows: CategoryRow[], inUse: Record<string, number>, existing: Category[]): { categories: Category[] } | { error: string } {
  const filled = rows.map((r) => ({ id: r.id.trim(), en: r.en.trim().replace(/\s+/g, " "), no: r.no.trim().replace(/\s+/g, " ") })).filter((r) => r.en || r.no);
  if (!filled.length) return { error: "The shop needs at least one category." };
  if (filled.length > MAX_CATEGORIES) return { error: `That is more than ${MAX_CATEGORIES} categories. Fewer are easier to shop from.` };

  const known = new Set(existing.map((c) => c.id));
  const ids = new Set<string>();
  const names = { en: new Set<string>(), no: new Set<string>() };
  const categories: Category[] = [];
  for (const row of filled) {
    if (!row.en) return { error: `"${row.no}" needs an English name too.` };
    if (!row.no) return { error: `"${row.en}" needs a Norwegian name too, so the Norwegian shop doesn't show it in English.` };
    if (row.en.length > MAX_NAME || row.no.length > MAX_NAME) return { error: `"${row.en}" is too long. A category name can be up to ${MAX_NAME} characters.` };
    for (const lang of ["en", "no"] as const) {
      const key = row[lang].toLowerCase();
      if (names[lang].has(key)) return { error: `Two categories are called "${row[lang]}". Give one of them another name.` };
      names[lang].add(key);
    }
    // A row keeps its id if it is one we stored; anything else is new and gets one from its name.
    const id = known.has(row.id) && !ids.has(row.id) ? row.id : newCategoryId(row.en, [...known, ...ids]);
    ids.add(id);
    categories.push({ id, en: row.en, no: row.no });
  }

  for (const gone of existing.filter((c) => !ids.has(c.id))) {
    const n = inUse[gone.id] ?? 0;
    if (n > 0) return { error: `${n === 1 ? "One product is" : `${n} products are`} still in "${gone.en}". Move ${n === 1 ? "it" : "them"} to another category before removing it.` };
  }
  return { categories };
}
