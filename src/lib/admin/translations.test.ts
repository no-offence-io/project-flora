import { describe, expect, it } from "vitest";
import { fieldName, missingNorwegian, productMissingNorwegian } from "./translations";

const text = (en: string, no?: string) => [{ _key: "en", value: en }, ...(no !== undefined ? [{ _key: "no", value: no }] : [])];

describe("missingNorwegian", () => {
  it("finds text that is only in English", () => {
    expect(missingNorwegian({ title: text("About", "Om oss"), intro: text("Hello") })).toEqual(["intro"]);
  });

  it("counts an empty Norwegian box as missing", () => {
    expect(missingNorwegian({ intro: text("Hello", "   ") })).toEqual(["intro"]);
  });

  it("is content with both, with neither, and with Norwegian alone", () => {
    expect(missingNorwegian({ a: text("Hi", "Hei"), b: text("", ""), c: [{ _key: "no", value: "Bare norsk" }] })).toEqual([]);
  });

  it("looks inside lists and reports each kind of field once", () => {
    const doc = { colors: [{ _key: "a", name: text("Black") }, { _key: "b", name: text("Blue") }, { _key: "c", name: text("Red", "Rød") }], specs: [{ label: text("Material", "Materiale"), value: text("Leather") }] };
    expect(missingNorwegian(doc)).toEqual(["colors.name", "specs.value"]);
  });

  it("reads rich text", () => {
    const blocks = (s: string) => [{ _type: "block", children: [{ _type: "span", text: s }] }];
    expect(missingNorwegian({ body: [{ _key: "en", value: blocks("Our story") }] })).toEqual(["body"]);
    expect(missingNorwegian({ body: [{ _key: "en", value: blocks("Our story") }, { _key: "no", value: blocks("Vår historie") }] })).toEqual([]);
  });

  it("ignores things that are not translatable text", () => {
    expect(missingNorwegian({ _id: "x", priceOre: 1000, sizes: [{ _key: "s1", label: "M", stock: 2 }], images: [{ _key: "i1", asset: { _ref: "image-1" } }] })).toEqual([]);
  });
});

describe("productMissingNorwegian", () => {
  it("leaves the name alone, which is English in both languages, and photo names", () => {
    const product = { name: text("Miss Julie Leather"), description: text("A purse"), images: [{ _key: "i", alt: text("Miss Julie Leather – photo 1") }], colors: [{ _key: "c", name: text("Black", "Svart") }] };
    expect(productMissingNorwegian(product)).toEqual(["description"]);
  });
});

describe("fieldName", () => {
  it("says it the way the dashboard does", () => {
    expect(fieldName("description")).toBe("description");
    expect(fieldName("colors.name")).toBe("colour names");
    expect(fieldName("specs.value")).toBe("details");
    expect(fieldName("intro")).toBe("intro");
  });
});
