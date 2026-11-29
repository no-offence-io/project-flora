import { describe, expect, it } from "vitest";
import { colourPriceOre, priceFor, priceRange, struckPrice } from "./colour-prices";

const bag = { priceOre: 235_900, colors: [{ id: "Black", priceOre: undefined }, { id: "Cowhide", priceOre: 289_000 }, { id: "Blue" }] };

describe("colourPriceOre", () => {
  it("takes whole øre above zero and nothing else", () => {
    expect(colourPriceOre(289_000)).toBe(289_000);
    for (const bad of [0, -100, 12.5, "289000", null, undefined, NaN]) expect(colourPriceOre(bad)).toBeUndefined();
  });
});

describe("priceFor", () => {
  it("charges the colour's own price when it has one, and the product's otherwise", () => {
    expect(priceFor(bag, "Cowhide")).toBe(289_000);
    expect(priceFor(bag, "Black")).toBe(235_900);
    expect(priceFor(bag, "Blue")).toBe(235_900);
  });

  it("finds the colour whatever the capitals", () => {
    expect(priceFor(bag, " cowhide ")).toBe(289_000);
  });

  it("is the product's price until a colour is chosen, and for a colour it doesn't have", () => {
    expect(priceFor(bag)).toBe(235_900);
    expect(priceFor(bag, null)).toBe(235_900);
    expect(priceFor(bag, "Pink")).toBe(235_900);
  });

  it("takes the one colour of a single-colour piece without being told", () => {
    expect(priceFor({ priceOre: 100_000, colors: [{ id: "Red", priceOre: 120_000 }] })).toBe(120_000);
  });

  it("is the product's price for a piece without colours", () => {
    expect(priceFor({ priceOre: 100_000, colors: [] }, "Red")).toBe(100_000);
  });
});

describe("priceRange", () => {
  it("spans the colours", () => {
    expect(priceRange(bag)).toEqual({ fromOre: 235_900, toOre: 289_000, varies: true });
  });

  it("starts at a colour that costs less than the product", () => {
    expect(priceRange({ priceOre: 100_000, colors: [{ priceOre: 80_000 }, {}] })).toEqual({ fromOre: 80_000, toOre: 100_000, varies: true });
  });

  it("leaves out the product's own price when every colour has one", () => {
    expect(priceRange({ priceOre: 100_000, colors: [{ priceOre: 150_000 }, { priceOre: 160_000 }] })).toEqual({ fromOre: 150_000, toOre: 160_000, varies: true });
  });

  it("is one price when nothing differs", () => {
    expect(priceRange({ priceOre: 100_000, colors: [] })).toEqual({ fromOre: 100_000, toOre: 100_000, varies: false });
    expect(priceRange({ priceOre: 100_000, colors: [{}, { priceOre: null }, { priceOre: 100_000 }] }).varies).toBe(false);
  });
});

describe("struckPrice", () => {
  it("strikes a previous price only when it is higher than the one shown", () => {
    expect(struckPrice(150_000, 100_000)).toBe(150_000);
    expect(struckPrice(150_000, 150_000)).toBeUndefined();
    expect(struckPrice(150_000, 180_000)).toBeUndefined();
    expect(struckPrice(undefined, 100_000)).toBeUndefined();
    expect(struckPrice(null, 100_000)).toBeUndefined();
  });
});
