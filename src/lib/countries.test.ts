import { describe, expect, it } from "vitest";
import { ALL_COUNTRIES, canonicalCountry, countriesOffered, sameCountryName, splitCountries } from "./countries";
import { shippingFor, type ShippingRules } from "./pricing";
import { sameCountry } from "./regions";

const FALLBACK = ["Norway", "Sweden", "Denmark", "Finland", "Germany", "United Kingdom"];

describe("country names", () => {
  it("knows the ways a country is written", () => {
    expect(canonicalCountry("UK")).toBe("United Kingdom");
    expect(canonicalCountry("england")).toBe("United Kingdom");
    expect(canonicalCountry("USA")).toBe("United States");
    expect(canonicalCountry("Norge")).toBe("Norway");
    expect(canonicalCountry("  the netherlands ")).toBe("Netherlands");
    expect(canonicalCountry("Holland")).toBe("Netherlands");
    expect(canonicalCountry("Turkey")).toBe("Türkiye");
    expect(canonicalCountry("cote d'ivoire")).toBe("Côte d'Ivoire");
    expect(canonicalCountry("NO")).toBe("Norway");
    expect(canonicalCountry("Narnia")).toBeNull();
    expect(canonicalCountry("")).toBeNull();
  });

  it("treats aliases as the same country, and different ones as different", () => {
    expect(sameCountryName("UK", "United Kingdom")).toBe(true);
    expect(sameCountry("UK", "United Kingdom")).toBe(true);
    expect(sameCountry("USA", "United States")).toBe(true);
    expect(sameCountry("Norge", "Norway")).toBe(true);
    expect(sameCountry("Norway", "Sweden")).toBe(false);
    expect(sameCountry("Narnia", "narnia")).toBe(true);
    expect(sameCountry("Narnia", "Norway")).toBe(false);
  });

  it("splits a typed list, each country once", () => {
    expect(splitCountries("Norway, USA\nUK; united states\n\n norge ")).toEqual(["Norway", "USA", "UK"]);
  });
});

describe("countries offered in the checkout", () => {
  it("every country, minus the exceptions, zone countries included once", () => {
    const list = countriesOffered({ everywhere: true, listed: ["Norway"], except: ["Russia", "UK"], zoneCountries: ["USA", "Australia"], fallback: FALLBACK });
    expect(list.length).toBe(ALL_COUNTRIES.length - 2);
    expect(list).not.toContain("Russia");
    expect(list).not.toContain("United Kingdom");
    expect(list).toContain("United States");
    expect(list).not.toContain("USA");
    expect(list.filter((c) => c === "Australia")).toHaveLength(1);
    expect(list).toContain("Venezuela");
  });

  it("a zone country the built-in list lacks is still offered as written", () => {
    expect(countriesOffered({ everywhere: true, listed: [], except: [], zoneCountries: ["Atlantis"], fallback: FALLBACK })).toContain("Atlantis");
  });

  it("only the listed countries, or the built-in few when none are listed", () => {
    expect(countriesOffered({ everywhere: false, listed: ["Norway", "USA"], except: ["Norway"], zoneCountries: ["United States", "UK"], fallback: FALLBACK })).toEqual(["Norway", "USA", "UK"]);
    expect(countriesOffered({ everywhere: false, listed: [], except: [], zoneCountries: [], fallback: FALLBACK })).toEqual(FALLBACK);
  });
});

describe("a zone written one way, a checkout country written another", () => {
  const rules: ShippingRules = {
    shippingOre: 20_000,
    freeShippingFromOre: null,
    shipsTo: [],
    zones: [{ name: "UK", countries: ["UK"], shippingOre: 15_000, freeShippingFromOre: null }],
  };
  it("United Kingdom chosen in the checkout pays the UK zone's price", () => {
    expect(shippingFor(rules, "United Kingdom").shippingOre).toBe(15_000);
    expect(shippingFor(rules, "Venezuela").shippingOre).toBe(20_000);
  });
});
