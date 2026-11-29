/*
 * A colour can cost something else than the piece does: the black bag 2 359 kr, the cowhide one
 * 2 890. A colour with no price of its own costs what the product costs. Pure, and shared by the
 * shop's pages (what to show) and the checkout (what to charge), so the two cannot disagree.
 *
 * Which colour counts: the one chosen; or, for a piece in a single colour, that one, since nobody
 * is asked to choose it. With several colours and none chosen yet there is no one price, and the
 * shop shows the lowest as "from".
 */

/** A colour's own price as stored: whole øre above zero. Anything else means "the product's price". */
export const colourPriceOre = (v: unknown): number | undefined => (typeof v === "number" && Number.isInteger(v) && v > 0 ? v : undefined);

type Priced = { priceOre: number; colors: { id?: string; priceOre?: number }[] };

/** What one of it costs in the colour chosen (by its English name), before any made-to-measure extra. */
export function priceFor(product: Priced, colourId?: string | null): number {
  const colours = product.colors.filter((c) => c.id);
  const wanted = colourId?.trim().toLowerCase();
  const colour = colours.length === 1 ? colours[0] : wanted ? colours.find((c) => c.id!.toLowerCase() === wanted) : undefined;
  return colourPriceOre(colour?.priceOre) ?? product.priceOre;
}

/** The lowest and highest price among its colours; the same number twice for a piece with one price. */
export function priceRange(product: { priceOre: number; colors: { priceOre?: number | null }[] }): { fromOre: number; toOre: number; varies: boolean } {
  const prices = product.colors.length ? product.colors.map((c) => colourPriceOre(c.priceOre) ?? product.priceOre) : [product.priceOre];
  const fromOre = Math.min(...prices);
  const toOre = Math.max(...prices);
  return { fromOre, toOre, varies: fromOre !== toOre };
}

/** The previous price to strike through next to a price shown: only when it really is higher. */
export const struckPrice = (compareAtOre: number | undefined | null, shownOre: number): number | undefined => (typeof compareAtOre === "number" && compareAtOre > shownOre ? compareAtOre : undefined);
