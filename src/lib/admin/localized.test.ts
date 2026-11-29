import { describe, expect, it } from "vitest";
import { withoutStaleNorwegian } from "./localized";

const text = (en: string, no?: string) => [{ _key: "en", value: en }, ...(no ? [{ _key: "no", value: no }] : [])];

describe("withoutStaleNorwegian", () => {
  it("lets the Norwegian go when the English changed and the Norwegian came back untouched", () => {
    expect(withoutStaleNorwegian(text("Made of suede", "Laget av lin"), text("Made of linen", "Laget av lin"))).toEqual(text("Made of suede"));
  });

  it("keeps the Norwegian when nothing changed", () => {
    expect(withoutStaleNorwegian(text("Made of linen", "Laget av lin"), text("Made of linen", "Laget av lin"))).toEqual(text("Made of linen", "Laget av lin"));
  });

  it("keeps a Norwegian text that was rewritten along with the English", () => {
    expect(withoutStaleNorwegian(text("Made of suede", "Laget av semsket skinn"), text("Made of linen", "Laget av lin"))).toEqual(text("Made of suede", "Laget av semsket skinn"));
  });

  it("does not mind spaces at the ends", () => {
    expect(withoutStaleNorwegian(text("Made of linen ", "Laget av lin"), text("Made of linen", "Laget av lin "))).toEqual(text("Made of linen ", "Laget av lin"));
  });

  it("does not take tidied spacing for a rewrite", () => {
    expect(withoutStaleNorwegian(text("Made of suede", "Laget av lin.\n\nVaskes kaldt."), text("Made of linen", "Laget av lin.\n\n\nVaskes kaldt.  "))).toEqual(text("Made of suede"));
  });

  it("leaves a text that is new alone", () => {
    expect(withoutStaleNorwegian(text("Blue", "Blå"), undefined)).toEqual(text("Blue", "Blå"));
    expect(withoutStaleNorwegian(text("Blue", "Blå"), null)).toEqual(text("Blue", "Blå"));
  });

  it("has nothing to do when there is no Norwegian", () => {
    expect(withoutStaleNorwegian(text("Made of suede"), text("Made of linen", "Laget av lin"))).toEqual(text("Made of suede"));
  });
});
