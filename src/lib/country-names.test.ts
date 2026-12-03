import { describe, expect, it } from "vitest";
import { COUNTRY_CODES } from "@/data/country-codes";
import { COUNTRY_NAMES_NO } from "@/data/country-names-no";
import { byCountryName, countryName, countryNameByIso } from "./country-names";

describe("country names in the shop's language", () => {
  it("leaves English as written", () => {
    expect(countryName("en", "Germany")).toBe("Germany");
    expect(countryName("en", "USA")).toBe("USA");
  });
  it("names a country in Norwegian, however the dashboard wrote it", () => {
    expect(countryName("no", "Germany")).toBe("Tyskland");
    expect(countryName("no", "Norway")).toBe("Norge");
    expect(countryName("no", "UK")).toBe("Storbritannia");
    expect(countryName("no", "United States")).toBe("USA");
    expect(countryNameByIso("no", "SE", "Sweden")).toBe("Sverige");
  });
  it("shows a place it does not know as written", () => {
    expect(countryName("no", "Atlantis")).toBe("Atlantis");
  });
  it("has a Norwegian name for every country the checkout can list", () => {
    for (const c of COUNTRY_CODES) expect(COUNTRY_NAMES_NO[c.iso], c.name).toBeTruthy();
  });
  it("sorts by the name shown", () => {
    expect(["Germany", "Sweden", "Austria"].sort(byCountryName("no"))).toEqual(["Sweden", "Germany", "Austria"]);
    expect(["Germany", "Sweden", "Austria"].sort(byCountryName("en"))).toEqual(["Austria", "Germany", "Sweden"]);
  });
});
