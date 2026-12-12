/*
 * Who carries the parcels, and where a customer follows one. Chosen on the order when it is sent
 * (Dashboard → Orders → an order → Send); the shipping email, the customer's own order page and
 * "Find my order" then lead to that carrier's tracking page.
 *
 * `fills` says whether the page opens with the number already in it. Checked in a browser for
 * YunTrack, Bring and Posten on 2026-12-12; DHL and FedEx turn automated visits away, so theirs
 * are the addresses those carriers document. VIO Shipping's page takes no number in its address:
 * the link opens the page and the customer pastes the number, which the email shows beside it.
 */
export type Carrier = { id: string; name: string; fills: boolean; url: (trackingNumber: string) => string };

const n = (trackingNumber: string) => encodeURIComponent(trackingNumber.trim());

export const CARRIERS: readonly Carrier[] = [
  { id: "yuntrack", name: "YunTrack", fills: true, url: (t) => `https://www.yuntrack.com/parcelTracking?id=${n(t)}` },
  { id: "vio", name: "VIO Shipping", fills: false, url: () => "https://tracking.vioshipping.com/" },
  { id: "dhl", name: "DHL", fills: true, url: (t) => `https://www.dhl.com/global-en/home/tracking.html?tracking-id=${n(t)}&submit=1` },
  { id: "fedex", name: "FedEx", fills: true, url: (t) => `https://www.fedex.com/fedextrack/?trknbr=${n(t)}` },
  { id: "bring", name: "Bring", fills: true, url: (t) => `https://sporing.bring.no/sporing/${n(t)}` },
  { id: "posten", name: "Posten", fills: true, url: (t) => `https://sporing.posten.no/sporing/${n(t)}` },
];

/** Sent some other way: the customer gets the number, and no link that could lead to the wrong place. */
export const NO_CARRIER = "other";

/** What the Send card starts on until an order has been sent: the one the shop uses most. */
export const DEFAULT_CARRIER = "yuntrack";

export const carrierOf = (id: string | null | undefined): Carrier | null => CARRIERS.find((c) => c.id === id) ?? null;

/** The carrier as the dashboard posted it: one we know, "other", or nothing. */
export const cleanCarrier = (value: unknown): string => {
  const id = String(value ?? "").trim();
  return id === NO_CARRIER || carrierOf(id) ? id : "";
};

/**
 * Where to follow a parcel. Nothing without a number, and nothing for an order that names no
 * carrier we know (orders sent before the carrier was asked for): a link to the wrong carrier is
 * worse than the number alone.
 */
export function trackingLink(carrier: string | null | undefined, trackingNumber: string | null | undefined): { name: string; url: string; fills: boolean } | null {
  const found = carrierOf(carrier);
  const number = (trackingNumber ?? "").trim();
  if (!found || !number) return null;
  return { name: found.name, url: found.url(number), fills: found.fills };
}
