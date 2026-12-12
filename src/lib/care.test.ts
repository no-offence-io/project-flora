import { describe, expect, it } from "vitest";
import { CARE_LINES, careRowsOf, careTextToKeep, cleanCareIcon, isStandardCare, MAX_CARE_LENGTH, MAX_CARE_ROWS, standardCareWords, STANDARD_CARE, tidyCareText } from "./care";
import { translator } from "./i18n";

describe("a product's care lines", () => {
  it("are the four the shop began with until a list is saved", () => {
    const standard = [
      { icon: "wash30", text: "" },
      { icon: "iron", text: "" },
      { icon: "noBleach", text: "" },
      { icon: "noTumble", text: "" },
    ];
    expect(careRowsOf(undefined)).toEqual(standard);
    expect(careRowsOf(null)).toEqual(standard);
    expect(careRowsOf("wash30")).toEqual(standard);
    expect(isStandardCare(careRowsOf(undefined))).toBe(true);
  });

  it("are none when the list is empty: a piece can show no care line at all", () => {
    expect(careRowsOf([])).toEqual([]);
    expect(isStandardCare([])).toBe(false);
  });

  it("are what was stored, in her order, repeats and all", () => {
    expect(
      careRowsOf([
        { icon: "wipe", text: "Wipe with a dry cloth" },
        { icon: "noWash", text: null },
        { icon: "dot", text: "Store in its dust bag" },
        { icon: "noWash" },
      ]),
    ).toEqual([
      { icon: "wipe", text: "Wipe with a dry cloth" },
      { icon: "noWash", text: "" },
      { icon: "dot", text: "Store in its dust bag" },
      { icon: "noWash", text: "" },
    ]);
  });

  it("leave out what cannot be shown, and treat an unknown symbol as none", () => {
    expect(careRowsOf([{ icon: "dot", text: "  " }, null, 7, "noWash", { icon: "bogus", text: "Keep dry" }, { text: "No symbol given" }])).toEqual([
      { icon: "dot", text: "Keep dry" },
      { icon: "dot", text: "No symbol given" },
    ]);
  });

  it("are a dozen at most, each short enough for the column", () => {
    expect(careRowsOf(Array.from({ length: 30 }, () => ({ icon: "noIron" })))).toHaveLength(MAX_CARE_ROWS);
    expect(careRowsOf([{ icon: "dot", text: "x".repeat(300) }])[0].text).toHaveLength(MAX_CARE_LENGTH);
  });

  it("are no longer the standard row once one line is changed", () => {
    const rows = careRowsOf(undefined);
    expect(isStandardCare([...rows.slice(0, 3), { icon: "noTumble", text: "Never tumble dry" }])).toBe(false);
    expect(isStandardCare([rows[1], rows[0], rows[2], rows[3]])).toBe(false);
    expect(isStandardCare(rows.slice(0, 3))).toBe(false);
    expect(STANDARD_CARE).toHaveLength(4);
  });
});

describe("a symbol", () => {
  it("is one we draw, or none", () => {
    expect(cleanCareIcon("noIron")).toBe("noIron");
    expect(cleanCareIcon(" wipe ")).toBe("wipe");
    expect(cleanCareIcon("dot")).toBe("dot");
    expect(cleanCareIcon("")).toBe("dot");
    expect(cleanCareIcon(null)).toBe("dot");
    expect(cleanCareIcon("<script>")).toBe("dot");
  });

  it("has standard words in both languages", () => {
    for (const lang of ["en", "no"] as const) {
      for (const id of CARE_LINES) {
        const words = standardCareWords(id, lang);
        expect(words, `${id} in ${lang}`).not.toBe(`care.${id}`);
        expect(words.length).toBeGreaterThan(3);
        expect(words.length).toBeLessThanOrEqual(MAX_CARE_LENGTH);
      }
    }
    expect(standardCareWords("noWash", "en")).toBe(translator("en")("care.noWash"));
    expect(standardCareWords("noWash", "en")).not.toBe(standardCareWords("noWash", "no"));
    expect(standardCareWords("dot", "en")).toBe("");
  });
});

describe("the text kept for a line", () => {
  it("is nothing while the box still holds the symbol's standard words, so the Norwegian shop gets its own", () => {
    expect(careTextToKeep("noWash", "Do not wash", "")).toEqual({});
    expect(careTextToKeep("noWash", "  Do not   wash ", undefined)).toEqual({});
    expect(careTextToKeep("noWash", "", "")).toEqual({});
    expect(careTextToKeep("noWash", "Do not wash", standardCareWords("noWash", "no"))).toEqual({});
  });

  it("is what she wrote once she changes it", () => {
    expect(careTextToKeep("noWash", "Never wash", "")).toEqual({ en: "Never wash" });
    expect(careTextToKeep("noWash", "Never wash", "Vask aldri")).toEqual({ en: "Never wash", no: "Vask aldri" });
    expect(careTextToKeep("noWash", "Do not wash", "Vask aldri")).toEqual({ no: "Vask aldri" });
  });

  it("is needed for a line without a symbol", () => {
    expect(careTextToKeep("dot", "Keep away from water", "")).toEqual({ en: "Keep away from water" });
    expect(careTextToKeep("dot", "", "Holdes unna vann")).toEqual({ no: "Holdes unna vann" });
    expect(careTextToKeep("dot", " ", "")).toBeNull();
  });

  it("is one tidy line", () => {
    expect(tidyCareText("  Keep away \n from   water ")).toBe("Keep away from water");
    expect(tidyCareText("x".repeat(300))).toHaveLength(MAX_CARE_LENGTH);
    expect(tidyCareText(undefined)).toBe("");
    expect(tidyCareText(["a"])).toBe("");
  });
});
