import { describe, expect, it } from "vitest";
import { withoutCategories } from "./categories";
import { categoriesOf, categoryLabel, checkCategories, childrenOf, chosenCategories, cleanTags, countByCategory, DEFAULT_CATEGORIES, foundUnder, inShownOrder, labelFor, newCategoryId, parseCategories, sharingFirst, toStored, withChildren } from "./categories";

const names = (en: string, no?: string) => [{ _key: "en", value: en }, ...(no ? [{ _key: "no", value: no }] : [])];
const ok = (r: ReturnType<typeof checkCategories>) => { if ("error" in r) throw new Error(r.error); return r.categories; };
const err = (r: ReturnType<typeof checkCategories>) => ("error" in r ? r.error : "no error");

describe("parseCategories", () => {
  it("is the five the shop started with until something is saved", () => {
    expect(parseCategories(undefined)).toEqual(DEFAULT_CATEGORIES);
    expect(parseCategories(null)).toEqual(DEFAULT_CATEGORIES);
    expect(parseCategories([])).toEqual(DEFAULT_CATEGORIES);
  });

  it("reads what was stored, in alphabetical order", () => {
    expect(parseCategories([{ id: "Dresses", name: names("Dresses", "Kjoler") }, { id: "Tops", name: names("Tops", "Topper") }])).toEqual([{ id: "Dresses", en: "Dresses", no: "Kjoler" }, { id: "Tops", en: "Tops", no: "Topper" }]);
  });

  it("skips what it cannot use, and a repeated id", () => {
    expect(parseCategories([{ id: "", name: names("X") }, { id: "A", name: [] }, { id: "B", name: names("Bags") }, { id: "B", name: names("Again") }, "nonsense"])).toEqual([{ id: "B", en: "Bags", no: "" }]);
  });

  it("survives a round trip through storage", () => {
    const list = [{ id: "Yoga-wear", en: "Yoga wear", no: "Yogatøy" }, { id: "Tops", en: "Tops", no: "Topper" }];
    expect(parseCategories(toStored(list))).toEqual([list[1], list[0]]);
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
    expect(ok(checkCategories(list, { Tops: 4 }, existing)).find((c) => c.id === "Tops")).toEqual({ id: "Tops", en: "Tops & shirts", no: "Topper og skjorter" });
  });

  it("puts them in alphabetical order, whatever order they come in", () => {
    const list = rows().reverse();
    expect(ok(checkCategories(list, {}, existing)).map((c) => c.id)).toEqual(["Accessories", "Pants", "Sets", "Skirts", "Tops"]);
    expect(ok(checkCategories(rows(), {}, existing)).map((c) => c.id)).toEqual(["Accessories", "Pants", "Sets", "Skirts", "Tops"]);
  });

  it("gives a new category an id of its own", () => {
    const out = ok(checkCategories([...rows(), { id: "", en: "Dresses", no: "Kjoler" }], {}, existing));
    expect(out.find((c) => c.en === "Dresses")).toEqual({ id: "Dresses", en: "Dresses", no: "Kjoler" });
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

  it("will not remove a category that still has products in it, unless that was asked for", () => {
    const without = rows().filter((c) => c.id !== "Skirts");
    expect(err(checkCategories(without, { Skirts: 3 }, existing))).toBe('3 products are still in "Skirts". Press Remove on it again and say yes to taking it off those products, or move them to another category first.');
    expect(err(checkCategories(without, { Skirts: 1 }, existing))).toBe('One product is still in "Skirts". Press Remove on it again and say yes to taking it off that product, or move it to another category first.');
    expect(ok(checkCategories(without, { Skirts: 3 }, existing, ["Skirts"])).map((c) => c.id)).toEqual(["Accessories", "Pants", "Sets", "Tops"]);
    expect(ok(checkCategories(without, { Skirts: 0, Tops: 5 }, existing)).map((c) => c.id)).toEqual(["Accessories", "Pants", "Sets", "Tops"]);
  });

  it("needs at least one, and not too many", () => {
    expect(err(checkCategories([], {}, existing))).toBe("The shop needs at least one category.");
    expect(err(checkCategories([{ id: "", en: " ", no: " " }], {}, existing))).toBe("The shop needs at least one category.");
    expect(err(checkCategories(Array.from({ length: 31 }, (_, i) => ({ id: "", en: `C${i}`, no: `K${i}` })), {}, existing))).toMatch(/more than 30/);
    expect(err(checkCategories([{ id: "", en: "x".repeat(41), no: "y" }], {}, existing))).toMatch(/too long/);
  });
});


describe("a product's categories", () => {
  it("reads a list, or the single category a product had before", () => {
    expect(categoriesOf({ categories: ["Bags", "Accessories"] })).toEqual(["Bags", "Accessories"]);
    expect(categoriesOf({ category: "Tops" })).toEqual(["Tops"]);
    expect(categoriesOf({ categories: [], category: "Tops" })).toEqual(["Tops"]);
    // The list wins once there is one.
    expect(categoriesOf({ categories: ["Bags"], category: "Tops" })).toEqual(["Bags"]);
  });

  it("drops repeats, blanks and junk", () => {
    expect(categoriesOf({ categories: ["Bags", " Bags ", "", null, 7, "Tops"] })).toEqual(["Bags", "Tops"]);
    expect(categoriesOf({})).toEqual([]);
    expect(categoriesOf(null)).toEqual([]);
  });

  it("counts a product once in each of its categories", () => {
    expect(countByCategory([{ categories: ["Bags", "Accessories"] }, { category: "Accessories" }, { categories: ["Bags"] }, null])).toEqual({ Bags: 2, Accessories: 2 });
  });

  it("keeps what was ticked to categories that exist, in the shop's order", () => {
    expect(chosenCategories(["Accessories", "Tops", "made-up"], DEFAULT_CATEGORIES)).toEqual(["Tops", "Accessories"]);
    expect(chosenCategories([], DEFAULT_CATEGORIES)).toEqual([]);
  });

  it("puts products that share a category first, otherwise leaves the order alone", () => {
    const p = (slug: string, ...categories: string[]) => ({ slug, categories });
    const others = [p("skirt", "Skirts"), p("purse", "Bags", "Accessories"), p("top", "Tops"), p("ring", "Accessories")];
    expect(sharingFirst(others, p("bag", "Bags", "Accessories")).map((x) => x.slug)).toEqual(["purse", "ring", "skirt", "top"]);
    expect(sharingFirst(others, p("x", "Nothing")).map((x) => x.slug)).toEqual(["skirt", "purse", "top", "ring"]);
  });
});

describe("cleanTags", () => {
  it("splits, trims and keeps one of each", () => {
    expect(cleanTags(["Bag, purse ", "  Leather\nveske", "bag", "PURSE"])).toEqual(["Bag", "purse", "Leather", "veske"]);
    expect(cleanTags("cow; fringe,  hide")).toEqual(["cow", "fringe", "hide"]);
  });
  it("copes with nothing and with junk", () => {
    expect(cleanTags(undefined)).toEqual([]);
    expect(cleanTags([null, 3, " ", ",,"])).toEqual([]);
  });
  it("keeps to twenty words of thirty characters", () => {
    expect(cleanTags(Array.from({ length: 40 }, (_, i) => `word${i}`))).toHaveLength(20);
    expect(cleanTags(["x".repeat(80)])[0]).toHaveLength(30);
  });
});

describe("sub-categories", () => {
  const plus = { id: "plus", en: "+", no: "+" };
  const list = [{ id: "Tops", en: "Tops", no: "Topper" }, plus, { id: "Bags", en: "Bags", no: "Vesker", parent: "plus" }, { id: "Jewelry", en: "Jewelry", no: "Smykker", parent: "plus" }];

  it("keeps each sub-category after the category it is under, whatever order they arrive in", () => {
    const mixed = [list[2], list[0], list[3], list[1]];
    expect(inShownOrder(mixed).map((c) => c.id)).toEqual(["Tops", "plus", "Bags", "Jewelry"]);
  });

  it("goes one level deep and no further", () => {
    // Bags is under plus, so nothing can be put under Bags; a parent that doesn't exist or is itself is dropped too.
    const deep = inShownOrder([plus, { id: "Bags", en: "Bags", no: "Vesker", parent: "plus" }, { id: "Totes", en: "Totes", no: "Bærenett", parent: "Bags" }, { id: "Lost", en: "Lost", no: "Borte", parent: "nowhere" }, { id: "Self", en: "Self", no: "Selv", parent: "Self" }]);
    expect(deep.find((c) => c.id === "Totes")?.parent).toBeUndefined();
    expect(deep.find((c) => c.id === "Lost")?.parent).toBeUndefined();
    expect(deep.find((c) => c.id === "Self")?.parent).toBeUndefined();
    expect(deep.find((c) => c.id === "Bags")?.parent).toBe("plus");
  });

  it("stores and reads the grouping", () => {
    expect(parseCategories(toStored(list))).toEqual(list);
  });

  it("names a category of signs only", () => {
    expect(newCategoryId("+", [])).toBe("plus");
    expect(newCategoryId("+ more", [])).toBe("plus-more");
  });

  it("knows what is under a category, and where a product is found", () => {
    expect(childrenOf(list, "plus").map((c) => c.id)).toEqual(["Bags", "Jewelry"]);
    expect(withChildren(list, "plus")).toEqual(["plus", "Bags", "Jewelry"]);
    expect(withChildren(list, "Tops")).toEqual(["Tops"]);
    // A bag is found under "+" as well, without being ticked there.
    expect(foundUnder(["Bags"], list)).toEqual(["Bags", "plus"]);
    expect(foundUnder(["Tops", "Jewelry"], list)).toEqual(["Tops", "Jewelry", "plus"]);
  });

  it("takes the grouping from the dashboard's rows, new ones included", () => {
    const rows = [
      { key: "a", id: "Tops", en: "Tops", no: "Topper" },
      { key: "new1", id: "", en: "+", no: "+" },
      { key: "new2", id: "", en: "Bags", no: "Vesker", parentKey: "new1" },
      { key: "new3", id: "", en: "Jewelry", no: "Smykker", parentKey: "new1" },
    ];
    expect(ok(checkCategories(rows, {}, DEFAULT_CATEGORIES.slice(0, 1)))).toEqual([{ id: "Tops", en: "Tops", no: "Topper" }, { id: "plus", en: "+", no: "+" }, { id: "Bags", en: "Bags", no: "Vesker", parent: "plus" }, { id: "Jewelry", en: "Jewelry", no: "Smykker", parent: "plus" }]);
  });

  it("makes sub-categories top-level when the one above them is taken out", () => {
    const rows = [{ key: "Tops", id: "Tops", en: "Tops", no: "Topper" }, { key: "Bags", id: "Bags", en: "Bags", no: "Vesker", parentKey: "plus" }];
    expect(ok(checkCategories(rows, {}, list))).toEqual([{ id: "Bags", en: "Bags", no: "Vesker" }, { id: "Tops", en: "Tops", no: "Topper" }]);
  });

  it("lists them A to Z, the ones under another A to Z beneath it, and a name of signs after the rest", () => {
    // The owner's own list, as she had it on 2026-11-30.
    const hers = [
      { id: "Tops", en: "Tops", no: "Topper" }, { id: "Skirts", en: "Skirts", no: "Skjørt" }, { id: "Pants", en: "Pants", no: "Bukser" }, { id: "Sets", en: "Sets", no: "Sett" },
      plus, { id: "Jewelry", en: "Jewelry", no: "Smykker", parent: "plus" }, { id: "Bags", en: "Bags", no: "Vesker", parent: "plus" }, { id: "Patterns", en: "Patterns", no: "Mønstre", parent: "plus" }, { id: "All", en: "All", no: "Alle" },
    ];
    expect(inShownOrder(hers).map((c) => c.en)).toEqual(["All", "Pants", "Sets", "Skirts", "Tops", "+", "Bags", "Jewelry", "Patterns"]);
    // The Norwegian shop sorts by the Norwegian names, Æ Ø Å last as in Norwegian.
    expect(inShownOrder(hers, "no").map((c) => c.no)).toEqual(["Alle", "Bukser", "Sett", "Skjørt", "Topper", "+", "Mønstre", "Smykker", "Vesker"]);
    expect(inShownOrder([{ id: "a", en: "Ærmer", no: "Ærmer" }, { id: "b", en: "Øko", no: "Øko" }, { id: "c", en: "Zz", no: "Zz" }], "no").map((c) => c.id)).toEqual(["c", "a", "b"]);
    // Upper or lower case makes no difference; numbers count as numbers.
    expect(inShownOrder([{ id: "b", en: "bags", no: "" }, { id: "a", en: "Accessories", no: "" }, { id: "10", en: "Size 10", no: "" }, { id: "9", en: "Size 9", no: "" }]).map((c) => c.id)).toEqual(["a", "b", "9", "10"]);
  });
});

describe("removing a category that has products", () => {
  const existing = [
    { id: "all", en: "All", no: "Alle" },
    { id: "bags", en: "Bags", no: "Vesker" },
    { id: "tops", en: "Tops", no: "Topper" },
  ];
  const rest = [
    { id: "bags", en: "Bags", no: "Vesker" },
    { id: "tops", en: "Tops", no: "Topper" },
  ];

  it("is refused unless the dashboard says the question was answered with yes", () => {
    const r = checkCategories(rest, { all: 17 }, existing);
    expect("error" in r && r.error).toMatch(/17 products are still in "All"/);
    const one = checkCategories(rest, { all: 1 }, existing);
    expect("error" in one && one.error).toMatch(/One product is still in "All"/);
  });

  it("goes through when it is named, and says which categories went", () => {
    const r = checkCategories(rest, { all: 17 }, existing, ["all"]);
    expect("error" in r).toBe(false);
    if ("error" in r) return;
    expect(r.removed).toEqual(["all"]);
    expect(r.categories.map((c) => c.id)).toEqual(["bags", "tops"]);
  });

  it("does not let a yes for one category empty another", () => {
    const r = checkCategories([{ id: "tops", en: "Tops", no: "Topper" }], { all: 17, bags: 3 }, existing, ["all"]);
    expect("error" in r && r.error).toMatch(/3 products are still in "Bags"/);
  });

  it("removes an empty one without being asked, as before, and reports nothing removed when nothing went", () => {
    const r = checkCategories(rest, {}, existing);
    expect("error" in r ? null : r.removed).toEqual(["all"]);
    const same = checkCategories(existing, { all: 17 }, existing);
    expect("error" in same ? null : same.removed).toEqual([]);
  });

  it("takes the category off a product and keeps its others, the first left becoming its main one", () => {
    expect(withoutCategories({ categories: ["all", "bags", "tops"], category: "all" }, ["all"])).toEqual({ categories: ["bags", "tops"], category: "bags" });
    expect(withoutCategories({ categories: ["bags", "all"], category: "bags" }, ["all"])).toEqual({ categories: ["bags"], category: "bags" });
  });

  it("leaves a product with no category when it was only in that one, and one saved the old way too", () => {
    expect(withoutCategories({ categories: ["all"], category: "all" }, ["all"])).toEqual({ categories: [], category: null });
    expect(withoutCategories({ category: "all" }, ["all"])).toEqual({ categories: [], category: null });
  });

  it("does not touch a product that is in none of the removed categories", () => {
    expect(withoutCategories({ categories: ["bags"], category: "bags" }, ["all"])).toBeNull();
    expect(withoutCategories({ categories: ["bags"] }, [])).toBeNull();
    expect(withoutCategories(null, ["all"])).toBeNull();
  });
});

describe("the name the shop's own filter uses", () => {
  const existing = [
    { id: "all", en: "All", no: "Alle" },
    { id: "bags", en: "Bags", no: "Vesker" },
  ];

  it("cannot be given to a new category, in either language", () => {
    const en = checkCategories([{ id: "", en: "all", no: "Alt mulig" }], {}, []);
    expect("error" in en && en.error).toMatch(/already starts with "all"/);
    const no = checkCategories([{ id: "", en: "Everything", no: "Alle" }], {}, []);
    expect("error" in no && no.error).toMatch(/already starts with "Alle"/);
  });

  it("cannot be taken by renaming", () => {
    const r = checkCategories([{ id: "all", en: "All", no: "Alle" }, { id: "bags", en: "All ", no: "Vesker" }], {}, existing);
    expect("error" in r).toBe(true);
  });

  it("is left alone on a category that already has it, so the rest of the list can still be saved", () => {
    const r = checkCategories([{ id: "all", en: "All", no: "Alle" }, { id: "bags", en: "Handbags", no: "Håndvesker" }], { all: 17 }, existing);
    expect("error" in r).toBe(false);
  });
});
