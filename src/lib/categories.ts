/*
 * The shop's product categories: what they are called in each language and how they are grouped.
 * They are listed in alphabetical order. They are the owner's to add to, rename and group
 * (Dashboard → Categories), kept on the settings document. Pure, so the rules are tested on their
 * own; no server code in here, so the shop's filter and the dashboard's editor both use it.
 *
 * A category has an id that never changes and a name in each language. A product stores ids, so
 * renaming a category renames it on every product at once and nothing has to be moved. The five the
 * shop started with keep their old names as ids ("Tops"), which is what the products already hold.
 *
 * A category can sit under another one ("Bags" under "Accessories"): one level, no deeper. A product
 * in the sub-category is found under its parent too, without being ticked there as well. The list is
 * always kept in the order it is shown: each top-level category followed by its sub-categories.
 */
export type Category = { id: string; en: string; no: string; /** The id of the category it sits under, for a sub-category. */ parent?: string };

export const DEFAULT_CATEGORIES: Category[] = [
  { id: "Tops", en: "Tops", no: "Topper" },
  { id: "Skirts", en: "Skirts", no: "Skjørt" },
  { id: "Pants", en: "Pants", no: "Bukser" },
  { id: "Sets", en: "Sets", no: "Sett" },
  { id: "Accessories", en: "Accessories", no: "Tilbehør" },
];

export const MAX_CATEGORIES = 30;
const MAX_NAME = 40;

type Stored = { id?: unknown; name?: unknown; parent?: unknown };
const textIn = (name: unknown, lang: string): string => {
  const entry = Array.isArray(name) ? (name as { _key?: unknown; value?: unknown }[]).find((n) => n?._key === lang) : undefined;
  return typeof entry?.value === "string" ? entry.value.trim() : "";
};

/**
 * Puts a list in the order it is shown, and makes its grouping sound: each top-level category, then
 * the ones under it. A parent that isn't there, is the category itself, or is itself under another
 * (which would be two levels) is dropped, and the category becomes top-level.
 */
export function inShownOrder(list: Category[], lang: "en" | "no" = "en"): Category[] {
  const byId = new Map(list.map((c) => [c.id, c]));
  const sound = list.map((c): Category => {
    const p = c.parent ? byId.get(c.parent) : undefined;
    // The one above must be top-level itself: its own parent, if it names a real one, makes this a third level.
    const above = p?.parent && p.parent !== p.id ? byId.get(p.parent) : undefined;
    const ok = p && p.id !== c.id && !above;
    return ok ? { id: c.id, en: c.en, no: c.no, parent: c.parent } : { id: c.id, en: c.en, no: c.no };
  });
  const sorted = alphabetical(sound, lang);
  return sorted.filter((c) => !c.parent).flatMap((top) => [top, ...sorted.filter((c) => c.parent === top.id)]);
}

/**
 * Categories in alphabetical order by their name in a language (the English when there is no
 * Norwegian), the way the owner asked for them everywhere. Names that start with a letter or a digit
 * come first; one that starts with a sign ("+") comes after them. Sorting keeps the grouping, as
 * each group is sorted on its own when inShownOrder puts the list together.
 */
export function alphabetical<T extends { en: string; no?: string }>(list: T[], lang: "en" | "no"): T[] {
  const name = (c: T) => (lang === "no" && c.no ? c.no : c.en).trim();
  const sign = (c: T) => (/^[\p{L}\p{N}]/u.test(name(c)) ? 0 : 1);
  return [...list].sort((a, b) => sign(a) - sign(b) || name(a).localeCompare(name(b), lang === "no" ? "nb" : "en", { sensitivity: "base", numeric: true }));
}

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
    const parent = typeof item?.parent === "string" ? item.parent.trim() : "";
    out.push({ id, en, no: textIn(item?.name, "no"), ...(parent ? { parent } : {}) });
  }
  return out.length ? inShownOrder(out) : DEFAULT_CATEGORIES;
}

/** As the settings document stores them. */
export function toStored(categories: Category[]) {
  const text = (lang: string, value: string) => ({ _key: lang, _type: "internationalizedArrayStringValue", value });
  return categories.map((c) => ({ _key: c.id.replace(/[^A-Za-z0-9_-]/g, "-"), _type: "category", id: c.id, name: [text("en", c.en), ...(c.no ? [text("no", c.no)] : [])], ...(c.parent ? { parent: c.parent } : {}) }));
}

/** The name a visitor sees. Norwegian falls back to English only if someone left it empty, which saving does not allow. */
export const categoryLabel = (c: Category, lang: "en" | "no") => (lang === "no" && c.no ? c.no : c.en);

/** The name for a category id that is no longer in the list (a product left behind): the id itself, which was once its name. */
export const labelFor = (categories: Category[], id: string | undefined | null, lang: "en" | "no" = "en") => {
  const found = categories.find((c) => c.id === id);
  return found ? categoryLabel(found, lang) : (id ?? "");
};

/** The categories under one. */
export const childrenOf = (categories: Category[], id: string) => categories.filter((c) => c.parent === id);

/** A category and everything under it: what choosing it in a filter means. */
export const withChildren = (categories: Category[], id: string): string[] => [id, ...childrenOf(categories, id).map((c) => c.id)];

/** A product's categories and the ones they sit under: everywhere it is found. */
export function foundUnder(productCategories: string[], categories: Category[]): string[] {
  const parents = productCategories.map((id) => categories.find((c) => c.id === id)?.parent).filter((p): p is string => Boolean(p));
  return [...new Set([...productCategories, ...parents])];
}

/** An id for a new category, made from its English name: letters, digits and dashes, and not one already taken. */
export function newCategoryId(en: string, taken: Iterable<string>): string {
  const used = new Set([...taken].map((t) => t.toLowerCase()));
  // A name of signs only ("+") still gets a readable id.
  const base =
    en
      .replace(/\+/g, " plus ")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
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

/** A row as the dashboard posts it. `key` names the row on the page (a new one has no id yet); `parentKey` is the key of the row it sits under. */
export type CategoryRow = { id: string; en: string; no: string; key?: string; parentKey?: string };

/**
 * The list as the dashboard posted it, checked. `inUse` is how many products each category has;
 * `existing` is what was stored before. Returns the list to store, or the sentence to show.
 *
 * The rules: at least one category; every category has a name in both languages, so neither shop
 * shows a name in the other language; no two share a name; a category that products are in cannot
 * be removed until they have been moved. A row left entirely empty is simply dropped. A category
 * can sit under a top-level one; anything else it is put under is ignored and it stays top-level.
 */
/**
 * The shop's filter starts with its own "All" ("Alle" in Norwegian), which shows everything. A
 * category called the same sits in the list as a second "All", so a new or renamed category may
 * not take that name. One already called that stays as it is until it is renamed or taken out.
 */
const RESERVED = { en: "all", no: "alle" } as const;

/**
 * What a product's categories become when some categories are taken out of the shop: the same
 * list without them, and its main category the first that is left. `null` when the product is in
 * none of them and stays as it is.
 */
export function withoutCategories(product: { categories?: unknown; category?: unknown } | null | undefined, gone: Iterable<string>): { categories: string[]; category: string | null } | null {
  const out = new Set(gone);
  const before = categoriesOf(product);
  if (!before.some((id) => out.has(id))) return null;
  const categories = before.filter((id) => !out.has(id));
  return { categories, category: categories[0] ?? null };
}

/**
 * The list as the dashboard posted it, checked. A category with products in it can only go when
 * it is named in `drop`: the dashboard asks first ("take it off its 17 products?") and says so
 * with the form, so a stale or mistaken form can never empty a category by accident. `removed`
 * lists the stored categories that are no longer there.
 */
export function checkCategories(rows: CategoryRow[], inUse: Record<string, number>, existing: Category[], drop: Iterable<string> = []): { categories: Category[]; removed: string[] } | { error: string } {
  const filled = rows.map((r) => ({ id: r.id.trim(), en: r.en.trim().replace(/\s+/g, " "), no: r.no.trim().replace(/\s+/g, " "), key: r.key ?? "", parentKey: r.parentKey ?? "" })).filter((r) => r.en || r.no);
  if (!filled.length) return { error: "The shop needs at least one category." };
  if (filled.length > MAX_CATEGORIES) return { error: `That is more than ${MAX_CATEGORIES} categories. Fewer are easier to shop from.` };

  const known = new Set(existing.map((c) => c.id));
  const stored = new Map(existing.map((c) => [c.id, c]));
  const dropping = new Set(drop);
  const ids = new Set<string>();
  const idOfKey = new Map<string, string>();
  const names = { en: new Set<string>(), no: new Set<string>() };
  const categories: (Category & { parentKey: string })[] = [];
  for (const row of filled) {
    if (!row.en) return { error: `"${row.no}" needs an English name too.` };
    if (!row.no) return { error: `"${row.en}" needs a Norwegian name too, so the Norwegian shop doesn't show it in English.` };
    if (row.en.length > MAX_NAME || row.no.length > MAX_NAME) return { error: `"${row.en}" is too long. A category name can be up to ${MAX_NAME} characters.` };
    for (const lang of ["en", "no"] as const) {
      const key = row[lang].toLowerCase();
      if (names[lang].has(key)) return { error: `Two categories are called "${row[lang]}". Give one of them another name.` };
      names[lang].add(key);
      // New, or given this name just now: the one that already has it is left alone.
      const before = stored.get(row.id)?.[lang].toLowerCase();
      if (key === RESERVED[lang] && before !== key) return { error: `The shop's filter already starts with "${row[lang]}", which shows everything. Give this category another name.` };
    }
    // A row keeps its id if it is one we stored; anything else is new and gets one from its name.
    const id = known.has(row.id) && !ids.has(row.id) ? row.id : newCategoryId(row.en, [...known, ...ids]);
    ids.add(id);
    if (row.key) idOfKey.set(row.key, id);
    categories.push({ id, en: row.en, no: row.no, parentKey: row.parentKey });
  }

  const removed = existing.filter((c) => !ids.has(c.id));
  for (const gone of removed) {
    const n = inUse[gone.id] ?? 0;
    if (n > 0 && !dropping.has(gone.id)) return { error: `${n === 1 ? "One product is" : `${n} products are`} still in "${gone.en}". Press Remove on it again and say yes to taking it off ${n === 1 ? "that product" : "those products"}, or move ${n === 1 ? "it" : "them"} to another category first.` };
  }
  return { removed: removed.map((c) => c.id), categories: inShownOrder(categories.map(({ parentKey, ...c }) => ({ ...c, ...(idOfKey.get(parentKey) ? { parent: idOfKey.get(parentKey) } : {}) }))) };
}

/* ---- a product's categories ------------------------------------------------------------------ */

/**
 * The categories a product is in. It can be in several (a bag under both "Bags" and
 * "Accessories"), stored as a list of ids; a product saved before that was possible has a single
 * `category`, which counts as a list of one. No repeats, nothing empty.
 */
export function categoriesOf(product: { categories?: unknown; category?: unknown } | null | undefined): string[] {
  const many = Array.isArray(product?.categories) ? (product.categories as unknown[]) : [];
  const ids = (many.length ? many : [product?.category]).filter((id): id is string => typeof id === "string" && id.trim() !== "").map((id) => id.trim());
  return [...new Set(ids)];
}

/** How many products each category has: what the Categories page shows, and what stops one in use from being removed. */
export function countByCategory(products: ({ categories?: unknown; category?: unknown } | null)[]): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const p of products) for (const id of categoriesOf(p)) counts[id] = (counts[id] ?? 0) + 1;
  return counts;
}

/** The categories ticked on a product form, kept to ones that exist, in the shop's order. The first is the product's main one. */
export function chosenCategories(ticked: string[], categories: Category[]): string[] {
  const wanted = new Set(ticked.map((t) => t.trim()));
  return categories.filter((c) => wanted.has(c.id)).map((c) => c.id);
}

/** Others to show beside a product, those sharing a category with it first; within each group the order they came in. */
export function sharingFirst<T extends { categories: string[] }>(others: T[], current: { categories: string[] }): T[] {
  const mine = new Set(current.categories);
  const shares = (p: T) => p.categories.some((c) => mine.has(c));
  return [...others.filter(shares), ...others.filter((p) => !shares(p))];
}

/* ---- search words ---------------------------------------------------------------------------- */

export const MAX_TAGS = 20;

/**
 * A product's search words ("bag", "purse", "veske"): words a customer might type that are not in
 * its name. Tidied the same way wherever they come from: trimmed, one of each whatever its case,
 * commas and line breaks split into separate words, not too many and not too long.
 */
export function cleanTags(input: unknown): string[] {
  const raw = Array.isArray(input) ? input : typeof input === "string" ? [input] : [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of raw) {
    if (typeof item !== "string") continue;
    for (const part of item.split(/[,;\n]+/)) {
      const tag = part.trim().replace(/\s+/g, " ").slice(0, 30);
      const key = tag.toLowerCase();
      if (!tag || seen.has(key)) continue;
      seen.add(key);
      out.push(tag);
      if (out.length === MAX_TAGS) return out;
    }
  }
  return out;
}
