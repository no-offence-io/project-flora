import { describe, expect, it } from "vitest";
import { FRONT_ROW_CHOICES, frontCount, frontRows, frontRowsLabel } from "./front-products";

describe("the front page's products", () => {
  it("are the sliding row of six until a number of rows is chosen", () => {
    for (const nothing of [undefined, null, "", "abc", 0, 5, -2, 2.5, "22", {}, []]) expect(frontRows(nothing), String(nothing)).toBe(1);
    expect(frontCount(1)).toBe(6);
  });

  it("are two, three or four full rows of four when she chooses", () => {
    expect(frontRows(2)).toBe(2);
    expect(frontRows("3")).toBe(3);
    expect(frontRows(" 4 ")).toBe(4);
    expect([2, 3, 4].map((r) => frontCount(frontRows(r)))).toEqual([8, 12, 16]);
  });

  it("have a name for every choice in the dashboard", () => {
    expect(FRONT_ROW_CHOICES.map(frontRowsLabel)).toEqual(["One sliding row, 6 products (standard)", "Two rows, 8 products", "Three rows, 12 products", "Four rows, 16 products"]);
  });
});
