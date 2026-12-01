import "server-only";
import { getCheckoutProducts, getShippingRules } from "./catalog";
import type { QuotedLine } from "./checkout-schema";
import { checkDiscount, type DiscountProblem } from "./discounts";
import { computeTotals, type AppliedDiscount } from "./pricing";
import { cartOverStock, quoteLine, type LineProduct } from "./cart-lines";
import type { Totals } from "./money";
import { translator } from "./i18n";
import { parcelGrams } from "./shipping-rates";
import type { Lang } from "./language-shared";

export { METADATA_SITE } from "./order-metadata";

export type CartQuote = {
  lines: QuotedLine[];
  totals: Totals;
  /** `limited`: the code has a maximum number of uses. `holdKey`: this checkout's hold on one of them, once it has it. */
  discount: (AppliedDiscount & { docId: string; limited: boolean; holdKey?: string }) | null;
  discountError?: string;
  /** Which rule turned the code down, for code that needs to know and not just to say. */
  discountProblem?: DiscountProblem;
};

type CartLine = { id: string; quantity: number; size?: string; colour?: string; measurements?: { label: string; value: string }[] };

/**
 * Turn cart lines into priced lines from the catalogue in Sanity, read fresh. The client's copy of
 * the price is never consulted; anything it sent beyond id, quantity, size and measurements was
 * already rejected by the schema. The rules for each line, stock and made to measure included, are
 * in cart-lines.ts.
 */
export async function quoteCart(items: CartLine[], options: { country?: string; /** The state, for a country that has them; one that isn't its country's counts as none. */ region?: string; discountCode?: string; /** The customer's language, for anything said back to them. */ lang?: Lang } = {}): Promise<CartQuote | { error: string }> {
  const t = translator(options.lang ?? "en");
  const [products, rules] = await Promise.all([getCheckoutProducts(items.map((i) => i.id)), getShippingRules()]);
  const lines: QuotedLine[] = [];
  const priced: { product: LineProduct; line: QuotedLine }[] = [];
  for (const item of items) {
    const product = products.get(item.id);
    if (!product) return { error: t("err.unknownProduct") };

    const quoted = quoteLine(product, item, t);
    if ("error" in quoted) return { error: quoted.error };
    lines.push(quoted.line);
    priced.push({ product, line: quoted.line });
  }
  // Each line fits the stock on its own; together they must too.
  const short = cartOverStock(priced, t);
  if (short) return { error: short };

  const subtotalOre = lines.reduce((sum, l) => sum + l.unitPriceOre * l.quantity, 0);
  let discount: CartQuote["discount"] = null;
  let discountError: string | undefined;
  let discountProblem: DiscountProblem | undefined;
  if (options.discountCode) {
    const check = await checkDiscount(options.discountCode, subtotalOre, t);
    if (check.ok) discount = { ...check.discount, docId: check.docId, limited: check.limited };
    else {
      discountError = check.reason;
      discountProblem = check.problem;
    }
  }

  // The parcel: each product's weight (packed) times how many, for shipping priced by weight. A
  // digital product (a pattern sent as a file) weighs nothing and needs no parcel; an order of
  // nothing but those has no shipping at all.
  const sent = items.filter((item) => !products.get(item.id)?.digital);
  const grams = parcelGrams(sent.map((item) => ({ grams: products.get(item.id)?.weightGrams ?? 0, quantity: item.quantity })));
  return { lines, totals: computeTotals(lines, rules, { country: options.country, region: options.region, discount, grams, noParcel: sent.length === 0 }), discount, ...(discountError ? { discountError, discountProblem } : {}) };
}

export { quoteToMetadata, linesFromMetadata, type MetadataLine } from "./order-metadata";
