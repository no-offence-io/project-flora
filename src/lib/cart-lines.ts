import type { QuotedLine } from "./checkout-schema";
import type { ProductSize, Sizing } from "./catalog-types";
import { translator, type Translate } from "./i18n";
import { colourPriceOre } from "./colour-prices";

/** The words for a refusal, in the customer's language; English where nobody says otherwise (the tests, mostly). */
const ENGLISH = translator("en");
const named = (name: string, size?: string) => `${name}${size ? ` (${size})` : ""}`;
const shortOf = (t: Translate, name: string, available: number, size?: string) => (available === 0 ? t("err.soldOut", { name: named(name, size) }) : t("err.onlyLeft", { count: available, name: named(name, size) }));

/*
 * One cart line, priced and checked against the product as it is in the catalogue right now. Pure,
 * so the rules that decide what a customer pays and what stock they may take are tested on their own.
 *
 *   sizes          a size from the list is required, limited by that size's stock;
 *                  or, when the product offers it, made to measure: measurements instead of a size,
 *                  at the price plus the made-to-measure extra, made to order (no stock involved).
 *   measurements   measurements are required; limited by the product's single stock number.
 *   none           limited by the product's single stock number.
 *
 * Stock: a product set not to count stock has no limit, whichever way it is sized.
 *
 * Colour: a product with colours needs one of them (by its English name); with a single colour,
 * that one is taken. A product without colours ignores whatever colour is sent. A colour with a
 * price of its own is charged at that price in place of the product's; the made-to-measure extra
 * goes on top of whichever applies. A size with a price of its own moves the price by how much it
 * differs from the product's (lib/colour-prices.ts); made to measure takes no size, so no size price.
 *
 * The client's price is never consulted. Whatever it sent that doesn't belong to the chosen way of
 * sizing is dropped rather than carried into the order.
 */
export type LineProduct = { name: string; priceOre: number; stock: number; sizing: Sizing; sizes: ProductSize[]; tailored: boolean; tailoredExtraOre: number; /** False: stock isn't counted for this product, so nothing limits the quantity. */ trackStock?: boolean; /** English colour names; empty when the product has no colours. */ colours?: string[]; /** What a colour costs when that is not what the product costs: øre by English colour name. */ colourPrices?: Record<string, number> };
export type LineRequest = { id: string; quantity: number; size?: string; colour?: string; measurements?: { label: string; value: string }[] };

export function quoteLine(product: LineProduct, item: LineRequest, t: Translate = ENGLISH): { line: QuotedLine } | { error: string } {
  const hasMeasurements = Boolean(item.measurements && item.measurements.length > 0);
  const colours = product.colours ?? [];
  let colour: string | undefined;
  if (colours.length === 1) colour = colours[0];
  else if (colours.length > 1) {
    colour = colours.find((c) => c.toLowerCase() === item.colour?.trim().toLowerCase());
    if (!colour) return { error: t("err.chooseColour", { name: product.name }) };
  }
  const base = { id: item.id, name: product.name, quantity: item.quantity, ...(colour ? { colour } : {}) };
  // The price of the colour bought, when it has one of its own. Only a real, positive whole number counts.
  const own = colour !== undefined && product.colourPrices && Object.prototype.hasOwnProperty.call(product.colourPrices, colour) ? colourPriceOre(product.colourPrices[colour]) : undefined;
  const priceOre = own ?? product.priceOre;
  const counted = product.trackStock !== false;
  const tooMany = (available: number, size?: string) => shortOf(t, product.name, available, size);

  if (product.sizing === "sizes") {
    if (item.size) {
      const size = product.sizes.find((s) => s.label === item.size);
      if (!size) return { error: t("err.chooseSize", { name: product.name }) };
      if (counted && item.quantity > size.stock) return { error: tooMany(size.stock, size.label) };
      // A size with its own price moves the price by how much that differs from the product's.
      const ownSize = colourPriceOre(size.priceOre);
      return { line: { ...base, unitPriceOre: Math.max(0, priceOre + (ownSize === undefined ? 0 : ownSize - product.priceOre)), size: size.label } };
    }
    if (product.tailored && hasMeasurements) {
      return { line: { ...base, unitPriceOre: priceOre + product.tailoredExtraOre, measurements: item.measurements, tailored: true } };
    }
    return { error: t(product.tailored ? "err.chooseSizeOrTailored" : "err.chooseSize", { name: product.name }) };
  }

  if (product.sizing === "measurements" && !hasMeasurements) return { error: t("err.addMeasurements", { name: product.name }) };
  if (counted && item.quantity > product.stock) return { error: tooMany(product.stock) };
  return { line: { ...base, unitPriceOre: priceOre, ...(product.sizing === "measurements" ? { measurements: item.measurements } : {}) } };
}


/**
 * The whole cart against the stock, after each line has passed on its own. The same piece can sit
 * on several lines (two colours, two sets of measurements), and lines that each fit can together
 * ask for more than there is. Lines are added up per pool of stock: a size's own number for a sized
 * piece, the product's single number otherwise. Made to measure on a sized product, and products
 * that don't count stock, take from no pool.
 *
 * Returns the customer-facing reason when the cart asks for too much, or null when it fits.
 */
export function cartOverStock(entries: { product: LineProduct; line: QuotedLine }[], t: Translate = ENGLISH): string | null {
  const pools = new Map<string, { taken: number; available: number; name: string; size?: string }>();
  for (const { product, line } of entries) {
    if (product.trackStock === false || line.tailored) continue;
    const sized = product.sizing === "sizes";
    if (sized && !line.size) continue;
    const key = sized ? `${line.id}\n${line.size}` : line.id;
    const available = sized ? (product.sizes.find((s) => s.label === line.size)?.stock ?? 0) : product.stock;
    const pool = pools.get(key) ?? { taken: 0, available, name: product.name, ...(sized ? { size: line.size } : {}) };
    pool.taken += line.quantity;
    pools.set(key, pool);
  }
  for (const pool of pools.values()) if (pool.taken > pool.available) return shortOf(t, pool.name, pool.available, pool.size);
  return null;
}
