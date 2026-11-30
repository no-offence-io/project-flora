import { describe, expect, it } from "vitest";
import { isTailoredWord, SIZE_LABEL, splitSizes, tidySize } from "./size-labels";

describe("size labels", () => {
  it("splits several sizes typed in one box, the way the owner tried it", () => {
    expect(splitSizes("xxs, xs, s, m, l, xl ,xxl")).toEqual(["XXS", "XS", "S", "M", "L", "XL", "XXL"]);
    expect(splitSizes("XXS,XS,S")).toEqual(["XXS", "XS", "S"]);
    expect(splitSizes("36; 38\n40")).toEqual(["36", "38", "40"]);
    expect(splitSizes(" , ,")).toEqual([]);
  });
  it("writes letter sizes in capitals and leaves the rest as typed", () => {
    expect(tidySize("xl")).toBe("XL");
    expect(tidySize("2xl")).toBe("2XL");
    expect(tidySize("m")).toBe("M");
    expect(tidySize("One size")).toBe("One size");
    expect(tidySize("38")).toBe("38");
    expect(tidySize("  s/m ")).toBe("s/m");
  });
  it("knows Tailored is not a size", () => {
    expect(isTailoredWord("Tailored")).toBe(true);
    expect(isTailoredWord(" tailored ")).toBe(true);
    expect(isTailoredWord("Tall")).toBe(false);
  });
  it("accepts every size it makes", () => {
    for (const s of splitSizes("xxs, xs, s, m, l, xl, xxl, 36, One size, S/M")) expect(SIZE_LABEL.test(s)).toBe(true);
  });
});
