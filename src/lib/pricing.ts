import type { Totals } from "./money";
import { regionKey, sameCountry } from "./regions";
import { bandPrice, type WeightBand } from "./shipping-rates";

/**
 * Shipping, discount and VAT rules. These decide what a customer is charged, so they must never be
 * derivable from, or overridable by, anything the browser sends: the server reads the rules from
 * Site settings and the discount from its document, and the browser only ever names a country and
 * a code. Pure functions, so they are unit-tested (see src/lib/pricing.test.ts).
 *
 * Listed prices INCLUDE 25% Norwegian VAT (confirmed 2026-09-06). VAT is therefore never added on
 * top; `vatIncludedOre` is only the portion of the total that is tax, shown for the receipt.
 */
export const CURRENCY = "nok" as const;
export const VAT_RATE = 0.25;

/**
 * `rates`: prices by the parcel's weight (lib/shipping-rates.ts); none means `shippingOre` for every parcel.
 * `regions`: single states ("US-HI", lib/regions.ts). A state in a zone takes that zone's prices even
 * when its whole country is in another zone, so "the USA" and "Hawaii and Alaska" can be two zones.
 */
export type ShippingZone = { name: string; countries: string[]; regions?: string[]; shippingOre: number; freeShippingFromOre: number | null; rates?: WeightBand[] };
export type ShippingRules = {
  /** The flat price for countries in no zone. */
  shippingOre: number;
  /** Prices by weight for countries in no zone; none means `shippingOre`. */
  rates?: WeightBand[];
  freeShippingFromOre: number | null;
  zones: ShippingZone[];
  /** Countries offered in the checkout; empty means the built-in list. */
  shipsTo: string[];
};
export const DEFAULT_RULES: ShippingRules = { shippingOre: 8_900, freeShippingFromOre: 150_000, zones: [], shipsTo: [] };

/** A discount as validated by the server — see src/lib/discounts.ts for the checks that produce it. */
export type AppliedDiscount = { code: string; kind: "percent" | "amount" | "shipping"; value: number; freeShipping: boolean };

/** The zone a country, or a state of it, ships under: the state's own zone first, then the country's, else none (everywhere else). */
export function zoneFor(rules: ShippingRules, country?: string | null, region?: string | null): ShippingZone | undefined {
  if (!country) return undefined;
  const key = regionKey(country, region);
  return (key ? rules.zones.find((z) => (z.regions ?? []).includes(key)) : undefined) ?? rules.zones.find((z) => z.countries.some((c) => sameCountry(c, country)));
}

/** The price and threshold that apply to a country or its state (its zone's, or the ones for everywhere else) for a parcel of this weight. */
export function shippingFor(rules: ShippingRules, country?: string | null, grams = 0, region?: string | null): { shippingOre: number; freeShippingFromOre: number | null } {
  const zone = zoneFor(rules, country, region);
  return zone ? { shippingOre: bandPrice(zone.rates ?? [], grams, zone.shippingOre), freeShippingFromOre: zone.freeShippingFromOre } : { shippingOre: bandPrice(rules.rates ?? [], grams, rules.shippingOre), freeShippingFromOre: rules.freeShippingFromOre };
}

export function computeTotals(
  lines: { unitPriceOre: number; quantity: number }[],
  rules: ShippingRules = DEFAULT_RULES,
  options: { country?: string | null; /** The state, for a country that has them ("HI"). */ region?: string | null; discount?: AppliedDiscount | null; /** The parcel's weight, for shipping priced by weight. */ grams?: number; /** Nothing in the order is sent (only digital products): no shipping at all. */ noParcel?: boolean } = {},
): Totals {
  const subtotalOre = lines.reduce((sum, line) => sum + line.unitPriceOre * line.quantity, 0);

  const discount = options.discount ?? null;
  let discountOre = 0;
  if (discount?.kind === "percent") discountOre = Math.round((subtotalOre * Math.min(100, Math.max(0, discount.value))) / 100);
  if (discount?.kind === "amount") discountOre = Math.max(0, discount.value);
  discountOre = Math.min(discountOre, subtotalOre);
  const discounted = subtotalOre - discountOre;

  const zone = shippingFor(rules, options.country, options.grams ?? 0, options.region);
  const free =
    options.noParcel === true ||
    discounted === 0 ||
    Boolean(discount?.freeShipping || discount?.kind === "shipping") ||
    (zone.freeShippingFromOre !== null && discounted >= zone.freeShippingFromOre);
  const shippingOre = free ? 0 : zone.shippingOre;
  const totalOre = discounted + shippingOre;
  // Included VAT on a gross amount: gross × rate / (1 + rate)
  const vatIncludedOre = Math.round((totalOre * VAT_RATE) / (1 + VAT_RATE));
  return { currency: CURRENCY, subtotalOre, shippingOre, vatIncludedOre, totalOre, discountOre, ...(discount && discountOre + (free ? 1 : 0) > 0 ? { discountCode: discount.code } : {}) };
}
