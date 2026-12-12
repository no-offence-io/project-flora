import { describe, expect, it } from "vitest";
import { CARRIERS, carrierOf, cleanCarrier, DEFAULT_CARRIER, NO_CARRIER, trackingLink } from "./carriers";

describe("carriers", () => {
  it("knows the six the shop sends with, YunTrack first", () => {
    expect(CARRIERS.map((c) => c.id)).toEqual(["yuntrack", "vio", "dhl", "fedex", "bring", "posten"]);
    expect(carrierOf(DEFAULT_CARRIER)?.name).toBe("YunTrack");
  });

  it("leads to each carrier's own tracking page, with the number in the address where the page takes one", () => {
    expect(trackingLink("yuntrack", "YT2412345678901234")).toEqual({ name: "YunTrack", url: "https://www.yuntrack.com/parcelTracking?id=YT2412345678901234", fills: true });
    expect(trackingLink("dhl", "1234567890")?.url).toBe("https://www.dhl.com/global-en/home/tracking.html?tracking-id=1234567890&submit=1");
    expect(trackingLink("fedex", "123456789012")?.url).toBe("https://www.fedex.com/fedextrack/?trknbr=123456789012");
    expect(trackingLink("bring", "370722150123456789")?.url).toBe("https://sporing.bring.no/sporing/370722150123456789");
    expect(trackingLink("posten", "370722150123456789")?.url).toBe("https://sporing.posten.no/sporing/370722150123456789");
    expect(trackingLink("vio", "VIO123")).toEqual({ name: "VIO Shipping", url: "https://tracking.vioshipping.com/", fills: false });
  });

  it("keeps a number that is not plain letters and digits safe in the address", () => {
    expect(trackingLink("yuntrack", "  AB 12/3?x=1 ")?.url).toBe("https://www.yuntrack.com/parcelTracking?id=AB%2012%2F3%3Fx%3D1");
  });

  it("gives no link without a number, for 'other', or for an order that names no carrier", () => {
    expect(trackingLink("yuntrack", "")).toBeNull();
    expect(trackingLink("yuntrack", "   ")).toBeNull();
    expect(trackingLink(NO_CARRIER, "123")).toBeNull();
    expect(trackingLink(undefined, "370722150123456789")).toBeNull();
    expect(trackingLink("ups", "1Z999")).toBeNull();
  });

  it("takes from the form only a carrier it knows", () => {
    expect(cleanCarrier("dhl")).toBe("dhl");
    expect(cleanCarrier(" vio ")).toBe("vio");
    expect(cleanCarrier(NO_CARRIER)).toBe(NO_CARRIER);
    expect(cleanCarrier("https://evil.example")).toBe("");
    expect(cleanCarrier(null)).toBe("");
  });
});
