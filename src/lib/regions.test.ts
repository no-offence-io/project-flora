import { describe, expect, it } from "vitest";
import { computeTotals, shippingFor, zoneFor, type ShippingRules } from "./pricing";
import { ALL_REGION_KEYS, regionByKey, regionKey, regionProblem, regionsOf, sameCountry, US_STATES } from "./regions";

describe("US states", () => {
  it("knows the 50 states and Washington, D.C., under every name the shop uses for the country", () => {
    expect(US_STATES).toHaveLength(51);
    expect(ALL_REGION_KEYS.size).toBe(51);
    for (const name of ["USA", "United States", "united states of america", " US ", "U.S.A."]) expect(regionsOf(name)).toHaveLength(51);
    expect(regionsOf("Norway")).toEqual([]);
    expect(regionsOf(undefined)).toEqual([]);
    expect(sameCountry("USA", "United States")).toBe(true);
    expect(sameCountry("UK", "USA")).toBe(false);
    expect(sameCountry("Norway", " norway")).toBe(true);
  });

  it("stores a state as country and code, and only a real one", () => {
    expect(regionKey("USA", "hi")).toBe("US-HI");
    expect(regionKey("United States", "CA")).toBe("US-CA");
    expect(regionKey("USA", "XX")).toBeNull();
    expect(regionKey("Norway", "HI")).toBeNull();
    expect(regionKey("USA", "")).toBeNull();
    expect(regionByKey("US-HI")).toEqual({ country: "United States", countryCode: "US", code: "HI", name: "Hawaii" });
    expect(regionByKey("US-XX")).toBeNull();
    expect(regionByKey("nonsense")).toBeNull();
  });

  it("wants a state and a ZIP code that goes with Hawaii or Alaska only when it is in Hawaii or Alaska", () => {
    expect(regionProblem("Norway", undefined, "0150")).toBeNull();
    expect(regionProblem("USA", undefined, "90210")).toBe("err.chooseState");
    expect(regionProblem("USA", "ZZ", "90210")).toBe("err.chooseState");
    expect(regionProblem("USA", "CA", "9021")).toBe("err.zipFormat");
    expect(regionProblem("USA", "CA", "ABCDE")).toBe("err.zipFormat");
    expect(regionProblem("USA", "CA", "90210")).toBeNull();
    expect(regionProblem("USA", "CA", "90210-1234")).toBeNull();
    expect(regionProblem("USA", "NY", "100011234")).toBeNull();
    // Honolulu and Anchorage, with the state that goes with them and with a cheaper one.
    expect(regionProblem("USA", "HI", "96815")).toBeNull();
    expect(regionProblem("USA", "AK", "99501")).toBeNull();
    expect(regionProblem("USA", "CA", "96815")).toBe("err.zipState");
    expect(regionProblem("USA", "WA", "99501")).toBe("err.zipState");
    expect(regionProblem("USA", "HI", "90210")).toBe("err.zipState");
    expect(regionProblem("USA", "AK", "98101")).toBe("err.zipState");
    // Guam (969) is not Hawaii.
    expect(regionProblem("USA", "CA", "96910")).toBeNull();
  });
});

describe("shipping by state", () => {
  // As the owner asked: the whole USA at one price, Hawaii and Alaska at another.
  const rules: ShippingRules = {
    shippingOre: 20_000,
    freeShippingFromOre: null,
    zones: [
      { name: "USA", countries: ["USA"], shippingOre: 30_000, freeShippingFromOre: null },
      { name: "Hawaii and Alaska", countries: [], regions: ["US-HI", "US-AK"], shippingOre: 100_000, freeShippingFromOre: null, rates: [{ upToGrams: 500, shippingOre: 90_000 }, { upToGrams: 2000, shippingOre: 100_000 }] },
      { name: "Norway", countries: ["Norway"], shippingOre: 12_900, freeShippingFromOre: 150_000 },
    ],
    shipsTo: ["Norway", "USA"],
  };
  const one = [{ unitPriceOre: 100_000, quantity: 1 }];

  it("charges a state in a zone of its own that zone's price, and the rest of the country the country's", () => {
    expect(shippingFor(rules, "USA", 0, "CA").shippingOre).toBe(30_000);
    expect(shippingFor(rules, "United States", 0, "NY").shippingOre).toBe(30_000);
    expect(shippingFor(rules, "USA", 400, "HI").shippingOre).toBe(90_000);
    expect(shippingFor(rules, "USA", 1500, "AK").shippingOre).toBe(100_000);
    expect(zoneFor(rules, "USA", "hi")?.name).toBe("Hawaii and Alaska");
    expect(computeTotals(one, rules, { country: "USA", region: "HI", grams: 1500 }).shippingOre).toBe(100_000);
    expect(computeTotals(one, rules, { country: "USA", region: "CA", grams: 1500 }).shippingOre).toBe(30_000);
  });

  it("charges the country's price before the state is chosen, and for a state that is not real", () => {
    expect(shippingFor(rules, "USA").shippingOre).toBe(30_000);
    expect(shippingFor(rules, "USA", 0, "XX").shippingOre).toBe(30_000);
    // A state code means nothing outside its country.
    expect(shippingFor(rules, "Norway", 0, "HI").shippingOre).toBe(12_900);
  });

  it("charges a state everywhere else's price when neither it nor its country is in a zone", () => {
    const only: ShippingRules = { ...rules, zones: [rules.zones[1]] };
    expect(shippingFor(only, "USA", 0, "TX").shippingOre).toBe(20_000);
    expect(shippingFor(only, "USA", 400, "HI").shippingOre).toBe(90_000);
  });
});
