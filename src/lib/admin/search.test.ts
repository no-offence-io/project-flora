import { describe, expect, it } from "vitest";
import { fold, matches, PLACES, rank, wordsOf } from "./search";

describe("dashboard search", () => {
  it("ignores case, accents and Norwegian letters", () => {
    expect(fold("  Skjørt  Café ÆRE ")).toBe("skjort cafe aere");
    expect(matches(wordsOf("skjort"), "Skjørt")).toBe(true);
    expect(matches(wordsOf("CAFE"), "Café au lait")).toBe(true);
  });

  it("needs every word, in any field and any order", () => {
    expect(matches(wordsOf("ida oslo"), "Ida Mollan", "Oslo")).toBe(true);
    expect(matches(wordsOf("ida bergen"), "Ida Mollan", "Oslo")).toBe(false);
    expect(matches(wordsOf("FL-10"), "FL-1042")).toBe(true);
    expect(matches(wordsOf(""), "anything")).toBe(false);
    expect(matches(wordsOf("x"), null, undefined)).toBe(false);
  });

  it("puts the closest titles first", () => {
    const titles = ["Long linen dress", "Dress", "Dresses for summer", "Red dress"];
    expect(rank(titles, "dress", (t) => t)).toEqual(["Dress", "Dresses for summer", "Long linen dress", "Red dress"]);
  });

  it("finds places in the dashboard by what is set there", () => {
    const find = (q: string) => PLACES.filter((p) => matches(wordsOf(q), p.label, p.where, p.words)).map((p) => p.label);
    expect(find("coming soon")).toContain("Maintenance mode");
    expect(find("frakt")).toContain("Shipping");
    expect(find("logo")).toContain("Logo, fonts and colours");
    expect(new Set(PLACES.map((p) => p.label)).size).toBe(PLACES.length);
  });
});
