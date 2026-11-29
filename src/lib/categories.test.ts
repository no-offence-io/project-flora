import { describe, expect, it } from "vitest";
import { categoryLabel, checkCategories, DEFAULT_CATEGORIES, labelFor, newCategoryId, parseCategories, toStored } from "./categories";

const names = (en: string, no?: string) => [{ _key: "en", value: en }, ...(no ? [{ _key: "no", value: no }] : [])];
const ok = (r: ReturnType<typeof checkCategories>) => { if ("error" in r) throw new Error(r.error); return r.categories; };
const err = (r: ReturnType<typeof checkCategories>) => ("error" in r ? r.error : "no error");

describe("parseCategories", () => {
  it("is the five the shop started with until something is saved", () => {
    expect(parseCategories(undefined)).toEqual(DEFAULT_CATEGORIES);
    expect(parseCategories(null)).toEqual(DEFAULT_CATEGORIES);
    expect(parseCategories([])).toEqual(DEFAULT_CATEGORIES);
  });

  it("reads what was stored, in its order", () => {
    expect(parseCategories([{ id: "Dresses", name: names("Dresses", "Kjoler") }, { id: "Tops", name: names("Tops", "Topper") }])).toEqual([{ id: "Dresses", en: "Dresses", no: "Kjoler" }, { id: "Tops", en: "Tops", no: "Topper" }]);
  });

  it("skips what it cannot use, and a repeated id", () => {
    expect(parseCategories([{ id: "", name: names("X") }, { id: "A", name: [] }, { id: "B", name: names("Bags") }, { id: "B", name: names("Again") }, "nonsense"])).toEqual([{ id: "B", en: "Bags", no: "" }]);
  });

  it("survives a round trip through storage", () => {
    const list = [{ id: "Yoga-wear", en: "Yoga wear", no: "Yogatøy" }, { id: "Tops", en: "Tops", no: "Topper" }];
    expect(parseCategories(toStored(list))).toEqual(list);
  });
});

describe("labels", () => {
  const list = [{ id: "Tops", en: "Tops", no: "Topper" }, { id: "New", en: "New in", no: "" }];
  it("shows each language its own name", () => {
    expect(categoryLabel(list[0], "en")).toBe("Tops");
    expect(categoryLabel(list[0], "no")).toBe("Topper");
    expect(categoryLabel(list[1], "no")).toBe("New in");
  });
  it("still names a category that is no longer in the list", () => {
    expect(labelFor(list, "Tops", "no")).toBe("Topper");
    expect(labelFor(list, "Sets")).toBe("Sets");
    expect(labelFor(list, undefined)).toBe("");
  });
});

describe("newCategoryId", () => {
  it("makes a tidy id from the name", () => {
    expect(newCategoryId("Dresses", [])).toBe("Dresses");
    expect(newCategoryId("Yoga wear", [])).toBe("Yoga-wear");
    expect(newCategoryId("  Bags & belts! ", [])).toBe("Bags-belts");
    expect(newCategoryId("Skjørt og blå", [])).toBe("Skjort-og-bla");
    expect(newCategoryId("!!!", [])).toBe("Category");
  });
  it("never repeats one that is taken, whatever its case", () => {
    expect(newCategoryId("Tops", ["Tops"])).toBe("Tops-2");
    expect(newCategoryId("tops", ["Tops", "tops-2"])).toBe("tops-3");
  });
});

describe("checkCategories", () => {
  const existing = DEFAULT_CATEGORIES;
  const rows = () => existing.map((c) => ({ ...c }));

  it("keeps ids when names change, so products follow a rename", () => {
    const list = rows();
    list[0] = { id: "Tops", en: "Tops & shirts", no: "Topper og skjorter" };
    expect(ok(checkCategories(list, { Tops: 4 }, existing))[0]).toEqual({ id: "Tops", en: "Tops & shirts", no: "Topper og skjorter" });
  });

  it("keeps the order it is given", () => {
    const list = rows().reverse();
    expect(ok(checkCategories(list, {}, existing)).map((c) => c.id)).toEqual(["Accessories", "Sets", "Pants", "Skirts", "Tops"]);
  });

  it("gives a new category an id of its own", () => {
    const out = ok(checkCategories([...rows(), { id: "", en: "Dresses", no: "Kjoler" }], {}, existing));
    expect(out.at(-1)).toEqual({ id: "Dresses", en: "Dresses", no: "Kjoler" });
    // One named like an existing id does not take that id over.
    expect(ok(checkCategories([{ id: "Tops", en: "Shirts", no: "Skjorter" }, { id: "", en: "Tops", no: "Topper" }], {}, existing)).map((c) => c.id)).toEqual(["Tops", "Tops-2"]);
  });

  it("does not trust an id it never stored", () => {
    expect(ok(checkCategories([{ id: "made-up", en: "Bags", no: "Vesker" }], {}, existing))[0].id).toBe("Bags");
  });

  it("drops a row left empty and trims the rest", () => {
    expect(ok(checkCategories([{ id: "Tops", en: "  Tops  ", no: " Topper " }, { id: "", en: " ", no: "" }], {}, existing))).toEqual([{ id: "Tops", en: "Tops", no: "Topper" }]);
  });

  it("wants a name in both languages", () => {
    expect(err(checkCategories([{ id: "", en: "Dresses", no: "" }], {}, existing))).toMatch(/"Dresses" needs a Norwegian name too/);
    expect(err(checkCategories([{ id: "", en: "", no: "Kjoler" }], {}, existing))).toMatch(/"Kjoler" needs an English name too/);
  });

  it("refuses two with the same name, in either language", () => {
    expect(err(checkCategories([{ id: "Tops", en: "Tops", no: "Topper" }, { id: "", en: "tops", no: "Overdeler" }], {}, existing))).toMatch(/Two categories are called "tops"/);
    expect(err(checkCategories([{ id: "Tops", en: "Tops", no: "Topper" }, { id: "", en: "Shirts", no: "topper" }], {}, existing))).toMatch(/Two categories are called "topper"/);
  });

  it("will not remove a category that still has products in it", () => {
    const without = rows().filter((c) => c.id !== "Skirts");
    expect(err(checkCategories(without, { Skirts: 3 }, existing))).toBe('3 products are still in "Skirts". Move them to another category before removing it.');
    expect(err(checkCategories(without, { Skirts: 1 }, existing))).toBe('One product is still in "Skirts". Move it to another category before removing it.');
    expect(ok(checkCategories(without, { Skirts: 0, Tops: 5 }, existing)).map((c) => c.id)).toEqual(["Tops", "Pants", "Sets", "Accessories"]);
  });

  it("needs at least one, and not too many", () => {
    expect(err(checkCategories([], {}, existing))).toBe("The shop needs at least one category.");
    expect(err(checkCategories([{ id: "", en: " ", no: " " }], {}, existing))).toBe("The shop needs at least one category.");
    expect(err(checkCategories(Array.from({ length: 31 }, (_, i) => ({ id: "", en: `C${i}`, no: `K${i}` })), {}, existing))).toMatch(/more than 30/);
    expect(err(checkCategories([{ id: "", en: "x".repeat(41), no: "y" }], {}, existing))).toMatch(/too long/);
  });
});
