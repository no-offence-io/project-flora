/*
 * Which texts exist in English but not in Norwegian. The shop shows a visitor one language; a text
 * with no Norwegian falls back to English, and that is how a Norwegian page ends up half in
 * English. Pure, so it is tested on its own; the dashboard's health checks use it to say which
 * products or pages still have something to translate.
 *
 * Every translatable field is stored the same way: a list of `{ _key: "en" | "no", value }`.
 * Product names are left out on purpose: they are English in both languages, the brand's choice.
 */

type Entry = { _key?: unknown; value?: unknown };

const isTranslatable = (v: unknown): v is Entry[] =>
  Array.isArray(v) && v.length > 0 && v.every((x) => x && typeof x === "object" && "_key" in x && "value" in x) && v.some((x) => (x as Entry)._key === "en" || (x as Entry)._key === "no");

/** Plain text of a value, which is a string or rich text (blocks of spans). */
function textOf(value: unknown): string {
  if (typeof value === "string") return value.trim();
  if (Array.isArray(value)) return value.map((b) => (Array.isArray((b as { children?: unknown }).children) ? ((b as { children: { text?: string }[] }).children.map((c) => c.text ?? "").join("")) : "")).join(" ").trim();
  return "";
}

/** The fields of a document that have English and no Norwegian, as dotted paths ("description", "colors.name"). */
export function missingNorwegian(doc: Record<string, unknown>, skip: (path: string) => boolean = () => false): string[] {
  const missing = new Set<string>();
  const walk = (node: unknown, path: string) => {
    if (isTranslatable(node)) {
      const en = textOf(node.find((x) => x._key === "en")?.value);
      const no = textOf(node.find((x) => x._key === "no")?.value);
      if (en && !no && !skip(path)) missing.add(path);
      return;
    }
    if (Array.isArray(node)) node.forEach((x) => walk(x, path));
    else if (node && typeof node === "object") for (const [k, v] of Object.entries(node)) if (!k.startsWith("_")) walk(v, path ? `${path}.${k}` : k);
  };
  walk(doc, "");
  return [...missing];
}

/** The same, for a product: its name stays English, and the names of its photos are for screen readers, not worth a warning. */
export const productMissingNorwegian = (doc: Record<string, unknown>) => missingNorwegian(doc, (path) => path === "name" || path.endsWith(".alt"));

/** A path in words a shop owner would use. */
export function fieldName(path: string): string {
  if (path === "description") return "description";
  if (path.startsWith("colors")) return "colour names";
  if (path.startsWith("specs")) return "details";
  return path.split(".").pop() ?? path;
}
