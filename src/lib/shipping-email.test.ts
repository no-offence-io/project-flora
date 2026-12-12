import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { shippingEmail } from "./notify";

const order = { orderNumber: "FL-TEST0001", language: "en" as const, name: "Kari Nordmann", trackingNumber: "YT2412345678901234" };

describe("the shipping email and the carrier", () => {
  it("names the carrier under the number and sends the button to that carrier's tracking page", () => {
    const { html } = shippingEmail({ ...order, carrier: "yuntrack" });
    expect(html).toContain("YT2412345678901234");
    expect(html).toContain("Sent with YunTrack");
    expect(html).toContain('href="https://www.yuntrack.com/parcelTracking?id=YT2412345678901234"');
    expect(html).toContain("Track your parcel");
    expect(html).not.toContain("posten.no");
  });

  it("does the same for each carrier the shop sends with", () => {
    expect(shippingEmail({ ...order, trackingNumber: "1234567890", carrier: "dhl" }).html).toContain('href="https://www.dhl.com/global-en/home/tracking.html?tracking-id=1234567890&amp;submit=1"');
    expect(shippingEmail({ ...order, trackingNumber: "123456789012", carrier: "fedex" }).html).toContain('href="https://www.fedex.com/fedextrack/?trknbr=123456789012"');
    expect(shippingEmail({ ...order, trackingNumber: "370722150123456789", carrier: "bring" }).html).toContain('href="https://sporing.bring.no/sporing/370722150123456789"');
    expect(shippingEmail({ ...order, trackingNumber: "370722150123456789", carrier: "posten" }).html).toContain('href="https://sporing.posten.no/sporing/370722150123456789"');
    const vio = shippingEmail({ ...order, trackingNumber: "VIO123", carrier: "vio" }).html;
    expect(vio).toContain("Sent with VIO Shipping");
    expect(vio).toContain('href="https://tracking.vioshipping.com/"');
  });

  it("is in Norwegian for a Norwegian customer, and takes Ida's own words", () => {
    expect(shippingEmail({ ...order, language: "no", carrier: "bring" }).html).toContain("Sendt med Bring");
    expect(shippingEmail({ ...order, carrier: "dhl" }, { shipped_sentWith: { en: "Carried by" } }).html).toContain("Carried by DHL");
  });

  it("gives the number alone, and no button, for another carrier or an order that names none", () => {
    for (const carrier of ["other", undefined, ""]) {
      const { html } = shippingEmail({ ...order, carrier });
      expect(html).toContain("YT2412345678901234");
      expect(html).not.toContain("Sent with");
      expect(html).not.toContain("Track your parcel");
    }
  });

  it("says nothing about tracking when there is no number", () => {
    const { html } = shippingEmail({ ...order, trackingNumber: "", carrier: "yuntrack" });
    expect(html).not.toContain("Tracking number");
    expect(html).not.toContain("Track your parcel");
  });
});
