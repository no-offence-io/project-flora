/*
 * Shipping priced by weight: a few rows per zone, "up to 500 g: 15 kr, up to 700 g: 17 kr, up to
 * 1000 g: 20 kr", as the owner had them in her old shop. The parcel's weight is the products'
 * weights added up (each product has its weight, packed, on the dashboard). Pure, and shared by the
 * checkout (what to charge) and the dashboard (what to store), so the two cannot disagree.
 *
 *   - A parcel costs the price of the first row it fits under: 500 g exactly is the 500 g row.
 *   - A parcel heavier than the last row costs the last row's price; nothing is refused for being
 *     heavy, and the dashboard says so where the rows are set.
 *   - A zone with no rows has one price for every parcel, as before.
 *   - A product with no weight weighs nothing, and Notifications says which products have none.
 */

export type WeightBand = { upToGrams: number; shippingOre: number };

export const MAX_BANDS = 20;
/** 100 kg: far beyond any parcel, small enough that a slip of the finger is noticed. */
export const MAX_GRAMS = 100_000;

const wholeAbove = (v: unknown, min: number) => typeof v === "number" && Number.isInteger(v) && v >= min;

/** The rows as stored, made safe to price with: whole numbers only, lightest first, one row per weight. */
export function cleanBands(raw: unknown): WeightBand[] {
  if (!Array.isArray(raw)) return [];
  const rows = (raw as { upToGrams?: unknown; shippingOre?: unknown }[]).filter((b) => b && wholeAbove(b.upToGrams, 1) && (b.upToGrams as number) <= MAX_GRAMS && wholeAbove(b.shippingOre, 0)).map((b) => ({ upToGrams: b.upToGrams as number, shippingOre: b.shippingOre as number }));
  rows.sort((a, b) => a.upToGrams - b.upToGrams);
  return rows.filter((b, i) => i === 0 || b.upToGrams !== rows[i - 1].upToGrams).slice(0, MAX_BANDS);
}

/** What a parcel of this weight costs by these rows; the flat price when there are none. */
export function bandPrice(bands: WeightBand[], grams: number, flatOre: number): number {
  if (!bands.length) return flatOre;
  const weight = Number.isFinite(grams) && grams > 0 ? grams : 0;
  return (bands.find((b) => weight <= b.upToGrams) ?? bands[bands.length - 1]).shippingOre;
}

/** A product's weight as stored: whole grams, 0 when none is set or it makes no sense. */
export const gramsOf = (v: unknown): number => (wholeAbove(v, 1) && (v as number) <= MAX_GRAMS ? (v as number) : 0);

/** The parcel: every line's weight times how many. */
export const parcelGrams = (lines: { grams: number; quantity: number }[]): number => lines.reduce((sum, l) => sum + gramsOf(l.grams) * (Number.isInteger(l.quantity) && l.quantity > 0 ? l.quantity : 0), 0);

/** "2 890", "2890,50", "15.5" → øre. Empty → null (no value). Anything else → undefined (a mistake). */
export function kronerFrom(text: string): number | null | undefined {
  const s = text.replace(/\s/g, "").replace(",", ".");
  if (!s) return null;
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return undefined;
  return Math.round(Number(s) * 100);
}

/** "500", "1 000", "0,5 kg" is not accepted: grams as a whole number. Empty → null, a mistake → undefined. */
export function gramsFrom(text: string): number | null | undefined {
  const s = text.replace(/\s/g, "").replace(/g$/i, "");
  if (!s) return null;
  if (!/^\d+$/.test(s)) return undefined;
  const n = Number(s);
  return n >= 1 && n <= MAX_GRAMS ? n : undefined;
}

/**
 * The rows as the dashboard posted them, checked. `where` names the zone in the sentence shown when
 * something is wrong. A row left entirely empty is dropped; the rest need both a weight and a price.
 */
export function checkBands(rows: { upTo: string; price: string }[], where: string): { bands: WeightBand[] } | { error: string } {
  const bands: WeightBand[] = [];
  for (const row of rows) {
    const upTo = row.upTo.trim();
    const price = row.price.trim();
    if (!upTo && !price) continue;
    const grams = gramsFrom(upTo);
    const ore = kronerFrom(price);
    if (grams === null) return { error: `${where}: the row priced ${price} kr needs a weight, in grams.` };
    if (grams === undefined) return { error: `${where}: "${upTo}" is not a weight. Write it in whole grams, e.g. 500 (up to ${MAX_GRAMS / 1000} kg).` };
    if (ore === null) return { error: `${where}: the row up to ${grams} g needs a price.` };
    if (ore === undefined) return { error: `${where}: "${price}" is not a price. Write it in kroner, e.g. 89.` };
    if (bands.some((b) => b.upToGrams === grams)) return { error: `${where}: two rows go up to ${grams} g. Give each row its own weight.` };
    bands.push({ upToGrams: grams, shippingOre: ore });
  }
  if (bands.length > MAX_BANDS) return { error: `${where}: up to ${MAX_BANDS} weight rows.` };
  return { bands: bands.sort((a, b) => a.upToGrams - b.upToGrams) };
}

/** The rows in words: "0–500 g 15 kr · 501–700 g 17 kr · over 700 g 17 kr". */
export function describeBands(bands: WeightBand[], kr: (ore: number) => string): string {
  return bands
    .map((b, i) => `${i === 0 ? 0 : bands[i - 1].upToGrams + 1}–${b.upToGrams} g ${kr(b.shippingOre)}`)
    .concat(bands.length ? [`heavier ${kr(bands[bands.length - 1].shippingOre)}`] : [])
    .join(" · ");
}
