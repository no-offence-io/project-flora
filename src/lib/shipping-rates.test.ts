import { describe, expect, it } from "vitest";
import { bandPrice, checkBands, cleanBands, describeBands, gramsFrom, gramsOf, kronerFrom, parcelGrams } from "./shipping-rates";

// Ida's rows from her old shop: up to 500 g 15 kr, up to 700 g 17 kr, up to 1000 g 20 kr.
const ida = [
  { upToGrams: 500, shippingOre: 1_500 },
  { upToGrams: 700, shippingOre: 1_700 },
  { upToGrams: 1000, shippingOre: 2_000 },
];

describe("bandPrice", () => {
  it("charges the first row the parcel fits under", () => {
    expect(bandPrice(ida, 1, 8_900)).toBe(1_500);
    expect(bandPrice(ida, 499, 8_900)).toBe(1_500);
    expect(bandPrice(ida, 501, 8_900)).toBe(1_700);
    expect(bandPrice(ida, 950, 8_900)).toBe(2_000);
  });

  it("puts a parcel of exactly a row's weight in that row", () => {
    expect(bandPrice(ida, 500, 8_900)).toBe(1_500);
    expect(bandPrice(ida, 700, 8_900)).toBe(1_700);
    expect(bandPrice(ida, 1000, 8_900)).toBe(2_000);
  });

  it("charges the last row for a parcel heavier than every row", () => {
    expect(bandPrice(ida, 5_000, 8_900)).toBe(2_000);
  });

  it("charges the lightest row for a parcel of nothing (products with no weight)", () => {
    expect(bandPrice(ida, 0, 8_900)).toBe(1_500);
    expect(bandPrice(ida, NaN, 8_900)).toBe(1_500);
    expect(bandPrice(ida, -50, 8_900)).toBe(1_500);
  });

  it("is the flat price when there are no rows", () => {
    expect(bandPrice([], 700, 8_900)).toBe(8_900);
  });
});

describe("cleanBands", () => {
  it("sorts the rows, lightest first", () => {
    expect(cleanBands([ida[2], ida[0], ida[1]])).toEqual(ida);
  });

  it("drops rows that cannot be priced with", () => {
    expect(cleanBands([{ upToGrams: 0, shippingOre: 100 }, { upToGrams: 300.5, shippingOre: 100 }, { upToGrams: 300, shippingOre: -1 }, { upToGrams: 300, shippingOre: "12" }, { upToGrams: 200_000, shippingOre: 100 }, null, ida[0]])).toEqual([ida[0]]);
  });

  it("keeps one row per weight, and a free row is allowed", () => {
    expect(cleanBands([{ upToGrams: 500, shippingOre: 0 }, { upToGrams: 500, shippingOre: 900 }])).toHaveLength(1);
    expect(cleanBands([{ upToGrams: 500, shippingOre: 0 }])).toEqual([{ upToGrams: 500, shippingOre: 0 }]);
  });

  it("is nothing for anything that is not a list", () => {
    expect(cleanBands(undefined)).toEqual([]);
    expect(cleanBands({ upToGrams: 500 })).toEqual([]);
  });
});

describe("weights", () => {
  it("adds up the parcel", () => {
    expect(parcelGrams([{ grams: 450, quantity: 2 }, { grams: 120, quantity: 1 }])).toBe(1_020);
  });

  it("counts a product with no weight, or a nonsense one, as nothing", () => {
    expect(parcelGrams([{ grams: 0, quantity: 3 }, { grams: NaN, quantity: 1 }, { grams: 200, quantity: 1 }])).toBe(200);
    expect(gramsOf(undefined)).toBe(0);
    expect(gramsOf(12.5)).toBe(0);
    expect(gramsOf(-3)).toBe(0);
    expect(gramsOf(250)).toBe(250);
  });

  it("ignores a quantity that makes no sense", () => {
    expect(parcelGrams([{ grams: 100, quantity: -2 }, { grams: 100, quantity: 1.5 }])).toBe(0);
  });
});

describe("reading what was typed", () => {
  it("reads kroner the Norwegian way and the English way", () => {
    expect(kronerFrom("15")).toBe(1_500);
    expect(kronerFrom("2 890")).toBe(289_000);
    expect(kronerFrom("17,50")).toBe(1_750);
    expect(kronerFrom("17.5")).toBe(1_750);
    expect(kronerFrom("")).toBeNull();
    for (const bad of ["abc", "-5", "1.234", "15 kr", "1,2,3"]) expect(kronerFrom(bad)).toBeUndefined();
  });

  it("reads grams as whole numbers", () => {
    expect(gramsFrom("500")).toBe(500);
    expect(gramsFrom("1 000")).toBe(1_000);
    expect(gramsFrom("500g")).toBe(500);
    expect(gramsFrom("")).toBeNull();
    for (const bad of ["0", "0,5", "half", "-500", "100001"]) expect(gramsFrom(bad)).toBeUndefined();
  });
});

describe("checkBands", () => {
  it("takes Ida's rows in any order, and drops empty ones", () => {
    const rows = [{ upTo: "700", price: "17" }, { upTo: "", price: "" }, { upTo: "500", price: "15" }, { upTo: "1000", price: "20" }];
    expect(checkBands(rows, "Norway")).toEqual({ bands: ida });
  });

  it("says what is wrong, and where", () => {
    expect(checkBands([{ upTo: "500", price: "" }], "Norway")).toEqual({ error: "Norway: the row up to 500 g needs a price." });
    expect(checkBands([{ upTo: "", price: "15" }], "Norway")).toEqual({ error: "Norway: the row priced 15 kr needs a weight, in grams." });
    expect(checkBands([{ upTo: "0,5 kg", price: "15" }], "Norway")).toEqual({ error: 'Norway: "0,5 kg" is not a weight. Write it in whole grams, e.g. 500 (up to 100 kg).' });
    expect(checkBands([{ upTo: "500", price: "15 kr" }], "Norway")).toEqual({ error: 'Norway: "15 kr" is not a price. Write it in kroner, e.g. 89.' });
    expect(checkBands([{ upTo: "500", price: "15" }, { upTo: "500", price: "17" }], "Norway")).toEqual({ error: "Norway: two rows go up to 500 g. Give each row its own weight." });
  });

  it("is no rows when nothing was filled in", () => {
    expect(checkBands([{ upTo: " ", price: "" }], "Norway")).toEqual({ bands: [] });
  });
});

describe("describeBands", () => {
  it("puts the rows in words", () => {
    expect(describeBands(ida, (o) => `${o / 100} kr`)).toBe("0–500 g 15 kr · 501–700 g 17 kr · 701–1000 g 20 kr · heavier 20 kr");
  });
});
