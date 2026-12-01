/*
 * A colour can cost something else than the piece does: the black bag 2 359 kr, the cowhide one
 * 2 890. A colour with no price of its own costs what the product costs. Pure, and shared by the
 * shop's pages (what to show) and the checkout (what to charge), so the two cannot disagree.
 *
 * Which colour counts: the one chosen; or, for a piece in a single colour, that one, since nobody
 * is asked to choose it. With several colours and none chosen yet there is no one price, and the
 * shop shows the lowest as "from".
 */

/** A colour's or a size's own price as stored: whole øre above zero. Anything else means "the product's price". */
export const colourPriceOre = (v: unknown): number | undefined => (typeof v === "number" && Number.isInteger(v) && v > 0 ? v : undefined);

/** A size as the price rule needs it: its name, its stock and, when it has one, its own price. */
type PricedSize = { label: string; priceOre?: number | null; stock?: number };
type Priced = { priceOre: number; colors: { id?: string; priceOre?: number | null }[]; sizing?: string; sizes?: PricedSize[]; trackStock?: boolean; tailored?: boolean; tailoredExtraOre?: number };

/*
 * A size can cost something else too: the A6 notebook 450 kr, the A5 550. A size or a colour with a
 * price of its own moves the price by how much that differs from the product's; with both, both
 * differences count (the big size in the dear colour). A piece where only one of them has prices
 * costs exactly what that one says. Never below nothing.
 */
const sizeOf = (product: Priced, sizeLabel?: string | null) => (product.sizing === "sizes" && sizeLabel ? product.sizes?.find((s) => s.label === sizeLabel) : undefined);
/** How much a size moves the price: its own price less the product's, or nothing. */
export function sizeDifference(product: Priced, sizeLabel?: string | null): number {
  const own = colourPriceOre(sizeOf(product, sizeLabel)?.priceOre);
  return own === undefined ? 0 : own - product.priceOre;
}

/** What one of it costs in the colour (by its English name) and size chosen, before any made-to-measure extra. */
export function priceFor(product: Priced, colourId?: string | null, sizeLabel?: string | null): number {
  const colours = product.colors.filter((c) => c.id);
  const wanted = colourId?.trim().toLowerCase();
  const colour = colours.length === 1 ? colours[0] : wanted ? colours.find((c) => c.id!.toLowerCase() === wanted) : undefined;
  return Math.max(0, (colourPriceOre(colour?.priceOre) ?? product.priceOre) + sizeDifference(product, sizeLabel));
}

/** Whether the sizes of a sized piece cost different amounts, so each size says what it costs. */
export function sizesVary(product: Priced): boolean {
  if (product.sizing !== "sizes" || !product.sizes?.length) return false;
  return new Set(product.sizes.map((s) => sizeDifference(product, s.label))).size > 1;
}

/**
 * What a piece can still cost, given what has been chosen so far: the lowest and the highest price
 * over the colours and sizes still open. A colour chosen narrows it to that colour, a size to that
 * size; `size: "tailored"` is made to measure (the product's price and the made-to-measure extra,
 * no size price). Only what can be bought counts: a sold-out size sets no "from" price; with every
 * standard size sold out, made to measure does, or failing that the sizes as they were. The shop's price, its "from" price on cards
 * and for search engines, and the price on each size all come from here, and agree with what the
 * checkout charges (cart-lines.ts).
 */
export function rangeFor(product: Priced, chosen: { colour?: string | null; size?: string | null } = {}): { fromOre: number; toOre: number; varies: boolean } {
  const colours = product.colors.filter((c) => c.id);
  const wanted = chosen.colour?.trim().toLowerCase();
  const picked = colours.length === 1 ? colours : colours.filter((c) => c.id!.toLowerCase() === wanted);
  const colourPrices = (picked.length ? picked : product.colors.length ? product.colors : [{ priceOre: undefined }]).map((c) => colourPriceOre(c.priceOre) ?? product.priceOre);
  let moves: number[] = [0];
  if (product.sizing === "sizes") {
    const extra = product.tailored ? Math.max(0, product.tailoredExtraOre ?? 0) : 0;
    if (chosen.size === "tailored" && product.tailored) moves = [extra];
    else if (chosen.size && sizeOf(product, chosen.size)) moves = [sizeDifference(product, chosen.size)];
    else {
      const sizes = product.sizes ?? [];
      const buyable = sizes.filter((s) => product.trackStock === false || s.stock === undefined || s.stock > 0);
      // Made to measure is the choice beside the sizes, its extra said next to it; it only sets the
      // price shown when no standard size can be bought.
      const open = buyable.length ? buyable.map((s) => sizeDifference(product, s.label)) : product.tailored ? [extra] : [];
      moves = open.length ? open : sizes.length ? sizes.map((s) => sizeDifference(product, s.label)) : [0];
    }
  }
  const fromOre = Math.max(0, Math.min(...colourPrices) + Math.min(...moves));
  const toOre = Math.max(0, Math.max(...colourPrices) + Math.max(...moves));
  return { fromOre, toOre, varies: fromOre !== toOre };
}

/** The lowest and highest price it can be bought at; the same number twice for a piece with one price. */
export function priceRange(product: Priced): { fromOre: number; toOre: number; varies: boolean } {
  return rangeFor(product);
}

/** The previous price to strike through next to a price shown: only when it really is higher. */
export const struckPrice = (compareAtOre: number | undefined | null, shownOre: number): number | undefined => (typeof compareAtOre === "number" && compareAtOre > shownOre ? compareAtOre : undefined);
