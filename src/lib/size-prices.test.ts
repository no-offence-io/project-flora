import { describe, expect, it } from "vitest";
import { priceFor, priceRange, sizeDifference, sizesVary } from "./colour-prices";
import { quoteLine, type LineProduct } from "./cart-lines";
import { computeTotals, type ShippingRules } from "./pricing";

// Ida's notebook: A6 450 kr, A5 550 kr; the product's own price is 550.
const notebook = { priceOre: 55_000, colors: [], sizing: "sizes", sizes: [{ label: "A6", priceOre: 45_000 }, { label: "A5" }] };

describe("a size with a price of its own", () => {
  it("costs what the size says, and a size without one costs the product's price", () => {
    expect(priceFor(notebook, null, "A6")).toBe(45_000);
    expect(priceFor(notebook, null, "A5")).toBe(55_000);
    expect(priceFor(notebook)).toBe(55_000);
    expect(priceFor(notebook, null, "A4")).toBe(55_000);
  });

  it("shows the lowest as 'from' until a size is chosen", () => {
    expect(sizesVary(notebook)).toBe(true);
    expect(priceRange(notebook)).toEqual({ fromOre: 45_000, toOre: 55_000, varies: true });
  });

  it("means nothing for a piece not sold in sizes", () => {
    const loose = { ...notebook, sizing: "none" };
    expect(priceFor(loose, null, "A6")).toBe(55_000);
    expect(sizesVary(loose)).toBe(false);
    expect(priceRange(loose).varies).toBe(false);
    expect(sizeDifference(loose, "A6")).toBe(0);
  });

  it("adds both differences when a colour and a size each have a price", () => {
    const bag = { priceOre: 100_000, colors: [{ id: "Black" }, { id: "Cowhide", priceOre: 120_000 }], sizing: "sizes", sizes: [{ label: "S" }, { label: "L", priceOre: 115_000 }] };
    expect(priceFor(bag, "Black", "S")).toBe(100_000);
    expect(priceFor(bag, "Cowhide", "S")).toBe(120_000);
    expect(priceFor(bag, "Black", "L")).toBe(115_000);
    expect(priceFor(bag, "Cowhide", "L")).toBe(135_000);
    expect(priceRange(bag)).toEqual({ fromOre: 100_000, toOre: 135_000, varies: true });
  });

  it("ignores a stored size price that is not a whole positive number of øre", () => {
    const odd = { ...notebook, sizes: [{ label: "A6", priceOre: 0 }, { label: "A5", priceOre: -5 }, { label: "A4", priceOre: 12.5 }] };
    expect(priceFor(odd, null, "A6")).toBe(55_000);
    expect(sizesVary(odd)).toBe(false);
  });
});

describe("the checkout charges the size's price", () => {
  const product: LineProduct = { name: "Raw Leather Wrap Journal", priceOre: 55_000, stock: 0, sizing: "sizes", sizes: [{ label: "A6", stock: 3, priceOre: 45_000 }, { label: "A5", stock: 3 }], tailored: true, tailoredExtraOre: 10_000, trackStock: true };
  it("charges the A6 its own price and the A5 the product's", () => {
    expect(quoteLine(product, { id: "j", quantity: 1, size: "A6" })).toMatchObject({ line: { unitPriceOre: 45_000, size: "A6" } });
    expect(quoteLine(product, { id: "j", quantity: 1, size: "A5" })).toMatchObject({ line: { unitPriceOre: 55_000, size: "A5" } });
  });
  it("charges made to measure the product's price plus the extra, with no size price", () => {
    expect(quoteLine(product, { id: "j", quantity: 1, measurements: [{ label: "Waist", value: "70" }] })).toMatchObject({ line: { unitPriceOre: 65_000, tailored: true } });
  });
  it("adds a colour's difference to a size's", () => {
    const coloured: LineProduct = { ...product, colours: ["Red", "Black"], colourPrices: { Black: 60_000 } };
    expect(quoteLine(coloured, { id: "j", quantity: 1, size: "A6", colour: "Black" })).toMatchObject({ line: { unitPriceOre: 50_000 } });
    expect(quoteLine(coloured, { id: "j", quantity: 1, size: "A6", colour: "Red" })).toMatchObject({ line: { unitPriceOre: 45_000 } });
  });
  it("never trusts a price from the browser: the request has no say", () => {
    const sent = { id: "j", quantity: 1, size: "A6", unitPriceOre: 1, priceOre: 1 } as never;
    expect(quoteLine(product, sent)).toMatchObject({ line: { unitPriceOre: 45_000 } });
  });
});

describe("a digital product", () => {
  const rules: ShippingRules = { shippingOre: 20_000, freeShippingFromOre: null, zones: [{ name: "Norway", countries: ["Norway"], shippingOre: 12_900, freeShippingFromOre: null }], shipsTo: [] };
  it("pays no shipping when nothing in the order is sent", () => {
    const t = computeTotals([{ unitPriceOre: 19_900, quantity: 1 }], rules, { country: "Norway", noParcel: true });
    expect(t.shippingOre).toBe(0);
    expect(t.totalOre).toBe(19_900);
  });
  it("pays shipping as usual when something is sent", () => {
    expect(computeTotals([{ unitPriceOre: 19_900, quantity: 1 }], rules, { country: "Norway" }).shippingOre).toBe(12_900);
    expect(computeTotals([{ unitPriceOre: 19_900, quantity: 1 }], rules, { country: "Japan", noParcel: false }).shippingOre).toBe(20_000);
  });
});

describe("what a piece can still cost, as the shop shows it", () => {
  const nb = { ...notebook, sizes: [{ label: "A6", priceOre: 45_000, stock: 2 }, { label: "A5", stock: 2 }], trackStock: true };
  it("is one price once the size is chosen, and 'from' the lowest before", async () => {
    const { rangeFor } = await import("./colour-prices");
    expect(rangeFor(nb)).toEqual({ fromOre: 45_000, toOre: 55_000, varies: true });
    expect(rangeFor(nb, { size: "A6" })).toEqual({ fromOre: 45_000, toOre: 45_000, varies: false });
    expect(rangeFor(nb, { size: "A5" })).toEqual({ fromOre: 55_000, toOre: 55_000, varies: false });
  });
  it("applies a price every size shares, before a size is chosen too", async () => {
    const { rangeFor } = await import("./colour-prices");
    const same = { priceOre: 50_000, colors: [], sizing: "sizes", sizes: [{ label: "S", priceOre: 45_000 }, { label: "M", priceOre: 45_000 }] };
    expect(rangeFor(same)).toEqual({ fromOre: 45_000, toOre: 45_000, varies: false });
  });
  it("leaves a sold-out size out of 'from', unless every size is sold out", async () => {
    const { rangeFor } = await import("./colour-prices");
    const a6gone = { ...nb, sizes: [{ label: "A6", priceOre: 45_000, stock: 0 }, { label: "A5", stock: 2 }] };
    expect(rangeFor(a6gone)).toEqual({ fromOre: 55_000, toOre: 55_000, varies: false });
    const allGone = { ...nb, sizes: [{ label: "A6", priceOre: 45_000, stock: 0 }, { label: "A5", stock: 0 }] };
    expect(rangeFor(allGone).fromOre).toBe(45_000);
    // Stock not counted: every size can be bought.
    expect(rangeFor({ ...a6gone, trackStock: false }).fromOre).toBe(45_000);
  });
  it("narrows to the colour chosen, and prices a size over the colours still open", async () => {
    const { rangeFor } = await import("./colour-prices");
    const bag = { priceOre: 100_000, colors: [{ id: "Black" }, { id: "Cowhide", priceOre: 120_000 }], sizing: "sizes", sizes: [{ label: "S" }, { label: "L", priceOre: 115_000 }] };
    expect(rangeFor(bag, { colour: "Cowhide" })).toEqual({ fromOre: 120_000, toOre: 135_000, varies: true });
    expect(rangeFor(bag, { size: "L" })).toEqual({ fromOre: 115_000, toOre: 135_000, varies: true });
    expect(rangeFor(bag, { colour: "cowhide", size: "L" })).toEqual({ fromOre: 135_000, toOre: 135_000, varies: false });
  });
  it("prices Tailored, when chosen, at the product's price and the extra, and keeps the extra out of 'from' otherwise", async () => {
    const { rangeFor } = await import("./colour-prices");
    const pants = { priceOre: 227_900, colors: [], sizing: "sizes", sizes: [{ label: "S", stock: 1 }], trackStock: true, tailored: true, tailoredExtraOre: 30_000 };
    expect(rangeFor(pants)).toEqual({ fromOre: 227_900, toOre: 227_900, varies: false });
    expect(rangeFor(pants, { size: "tailored" })).toEqual({ fromOre: 257_900, toOre: 257_900, varies: false });
    expect(rangeFor({ ...pants, sizes: [{ label: "S", stock: 0 }] }).fromOre).toBe(257_900);
  });
});
