"use client";

import { useState } from "react";
import { describeBands, gramsFrom, kronerFrom, type WeightBand } from "@/lib/shipping-rates";
import { regionByKey, regionCountry, US_STATES } from "@/lib/regions";

/*
 * What shipping costs, set the way the owner had it in her old shop: zones of countries, and in each
 * zone either one price for every parcel or a few rows by weight ("up to 500 g: 15 kr"). Countries
 * in no zone use "Everywhere else", which works the same way.
 *
 * A zone can also hold single US states, ticked from a list: "Hawaii and Alaska" can cost more than
 * the rest of the USA. A state ticked in a zone takes that zone's prices even when the USA is in
 * another zone, and that other zone says which states it leaves out.
 *
 * It posts, per zone i: zoneKey_i, zoneName_i, zoneCountries_i, zoneRegions_i (one per state ticked, "US-HI"), zoneMode_i ("flat" | "weight"),
 * zonePrice_i, zoneFreeFrom_i, and its rows as zoneUpTo_i / zoneRate_i, once per row in order; and
 * for everywhere else the same without the number (restMode, shipping, freeShippingFrom, restUpTo,
 * restRate). The save action checks it all again (lib/shipping-rates.ts).
 */

export type ZoneValue = { key: string; name: string; countries: string[]; regions: string[]; shippingOre: number | null; freeShippingFromOre: number | null; rates: WeightBand[] };
type BandRow = { id: string; upTo: string; price: string };
type Zone = { id: string; key: string; name: string; countries: string; regions: string[]; statesOpen: boolean; mode: "flat" | "weight"; price: string; freeFrom: string; rows: BandRow[] };

let n = 0;
const nid = () => `r${Date.now().toString(36)}${n++}`;
const kroner = (ore: number | null | undefined) => (typeof ore === "number" ? String(ore / 100).replace(".", ",") : "");
const kr = (ore: number) => `${new Intl.NumberFormat("nb-NO", { maximumFractionDigits: 2 }).format(ore / 100)} kr`;
const rowsOf = (rates: WeightBand[]): BandRow[] => (rates.length ? rates.map((b) => ({ id: nid(), upTo: String(b.upToGrams), price: kroner(b.shippingOre) })) : [{ id: nid(), upTo: "", price: "" }]);
const toZone = (z: ZoneValue): Zone => ({ id: nid(), key: z.key, name: z.name, countries: z.countries.join(", "), regions: z.regions, statesOpen: false, mode: z.rates.length ? "weight" : "flat", price: kroner(z.shippingOre), freeFrom: kroner(z.freeShippingFromOre), rows: rowsOf(z.rates) });

/** The rows as typed, read for the summary line; anything not yet a weight and a price is left out. */
function preview(rows: BandRow[]): WeightBand[] {
  return rows
    .map((r) => ({ upToGrams: gramsFrom(r.upTo), shippingOre: kronerFrom(r.price) }))
    .filter((b): b is WeightBand => typeof b.upToGrams === "number" && typeof b.shippingOre === "number")
    .sort((a, b) => a.upToGrams - b.upToGrams);
}

const field = "w-full min-w-0 border border-black/20 bg-transparent p-[12px] font-gotham text-paragraph text-black outline-none placeholder:text-black/40 focus:border-black/60";
const small = "text-[11px] leading-normal";

function Bands({ prefix, rows, onChange }: { prefix: string; rows: BandRow[]; onChange: (rows: BandRow[]) => void }) {
  const set = (id: string, patch: Partial<BandRow>) => onChange(rows.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  const summary = preview(rows);
  return (
    <div className="flex flex-col gap-[8px]">
      <div className={`grid grid-cols-[1fr_1fr_auto] gap-[8px] ${small} text-black`}>
        <span>Parcel up to (grams)</span>
        <span>Costs (kr)</span>
        <span className="w-[64px]" />
      </div>
      {rows.map((r, j) => (
        <div key={r.id} className="grid grid-cols-[1fr_1fr_auto] items-center gap-[8px]">
          <input name={`${prefix}UpTo`} value={r.upTo} onChange={(e) => set(r.id, { upTo: e.target.value })} inputMode="numeric" placeholder={["500", "700", "1000"][j] ?? "e.g. 2000"} aria-label={`Row ${j + 1}: up to how many grams`} className={field} />
          <input name={`${prefix}Rate`} value={r.price} onChange={(e) => set(r.id, { price: e.target.value })} inputMode="decimal" placeholder={["15", "17", "20"][j] ?? "kr"} aria-label={`Row ${j + 1}: price in kroner`} className={field} />
          <button type="button" onClick={() => onChange(rows.length > 1 ? rows.filter((x) => x.id !== r.id) : [{ id: nid(), upTo: "", price: "" }])} className={`w-[64px] ${small} text-black/50 underline hover:text-black`}>
            Remove
          </button>
        </div>
      ))}
      <button type="button" onClick={() => onChange([...rows, { id: nid(), upTo: "", price: "" }])} className={`self-start ${small} text-black underline underline-offset-4 hover:opacity-60`}>
        + Add a row
      </button>
      <span className={`${small} text-black/50`} role="status">
        {summary.length ? describeBands(summary, kr) : "A parcel costs the price of the first row it fits under. A parcel heavier than the last row costs the last row's price."}
      </span>
    </div>
  );
}

function Mode({ name, value, onChange }: { name: string; value: "flat" | "weight"; onChange: (v: "flat" | "weight") => void }) {
  const option = "flex min-h-[44px] flex-1 cursor-pointer items-center gap-[10px] border border-black/20 px-[12px] py-[8px] transition-colors has-[:checked]:border-black";
  return (
    <div role="radiogroup" aria-label="How shipping is priced" className="flex flex-col gap-[8px] sm:flex-row">
      <label className={option}>
        <input type="radio" name={name} value="flat" checked={value === "flat"} onChange={() => onChange("flat")} className="h-[18px] w-[18px] accent-black" />
        One price for every parcel
      </label>
      <label className={option}>
        <input type="radio" name={name} value="weight" checked={value === "weight"} onChange={() => onChange("weight")} className="h-[18px] w-[18px] accent-black" />
        By weight
      </label>
    </div>
  );
}

export default function ShippingEditor({ zones: saved, rest }: { zones: ZoneValue[]; rest: { shippingOre: number | null; freeShippingFromOre: number | null; rates: WeightBand[] } }) {
  const [zones, setZones] = useState<Zone[]>(() => saved.map(toZone));
  const [restMode, setRestMode] = useState<"flat" | "weight">(rest.rates.length ? "weight" : "flat");
  const [restRows, setRestRows] = useState<BandRow[]>(() => rowsOf(rest.rates));
  const set = (id: string, patch: Partial<Zone>) => setZones((all) => all.map((z) => (z.id === id ? { ...z, ...patch } : z)));
  const add = () => setZones((all) => [...all, { id: nid(), key: "", name: "", countries: "", regions: [], statesOpen: false, mode: "weight", price: "", freeFrom: "", rows: rowsOf([]) }]);
  const hasUS = (z: Zone) => z.countries.split(/[,\n;]/).some((c) => regionCountry(c) === "US");
  /** "Hawaii, Alaska" and the zone(s) they are in, for a zone that has the whole USA. */
  const leftOut = (z: Zone) => zones.filter((o) => o.id !== z.id && o.regions.length).map((o) => `${o.regions.map((r) => regionByKey(r)?.name ?? r).join(", ")} (in ${o.name || "another zone"})`);
  const states = (z: Zone, i: number) => {
    const taken = new Map(zones.filter((o) => o.id !== z.id).flatMap((o) => o.regions.map((r) => [r, o.name || "another zone"] as const)));
    return (
      <div className="flex flex-col gap-[8px]">
        <button type="button" onClick={() => set(z.id, { statesOpen: !z.statesOpen })} aria-expanded={z.statesOpen} className={`self-start ${small} text-black underline underline-offset-4 hover:opacity-60`}>
          {z.statesOpen ? "Hide the US states" : z.regions.length ? `US states: ${z.regions.map((r) => regionByKey(r)?.name ?? r).join(", ")} (change)` : "+ Single US states (e.g. Hawaii, Alaska)"}
        </button>
        {/* Ticked states are sent whether the list is open or not. */}
        {!z.statesOpen && z.regions.map((r) => <input key={r} type="hidden" name={`zoneRegions_${i}`} value={r} />)}
        {z.statesOpen && (
          <fieldset className="m-0 flex flex-col gap-[8px] border-0 p-0">
            <legend className={`${small} mb-[8px] text-black/50`}>Tick the states this zone&apos;s prices are for. They take these prices even if the USA is in another zone.</legend>
            <div className="grid grid-cols-2 gap-x-[12px] gap-y-[2px] sm:grid-cols-3">
              {US_STATES.map((st) => {
                const key = `US-${st.code}`;
                const elsewhere = taken.get(key);
                return (
                  <label key={key} className={`flex min-h-[36px] cursor-pointer items-center gap-[8px] ${elsewhere ? "text-black/35" : "text-black"}`} title={elsewhere ? `In ${elsewhere}` : undefined}>
                    <input type="checkbox" name={`zoneRegions_${i}`} value={key} checked={z.regions.includes(key)} disabled={Boolean(elsewhere)} onChange={(e) => set(z.id, { regions: e.target.checked ? [...z.regions, key] : z.regions.filter((r) => r !== key) })} className="h-[18px] w-[18px] shrink-0 accent-black" />
                    <span className="min-w-0 truncate">{st.name}{elsewhere ? ` · ${elsewhere}` : ""}</span>
                  </label>
                );
              })}
            </div>
            {z.regions.length > 0 && (
              <button type="button" onClick={() => set(z.id, { regions: [] })} className={`self-start ${small} text-black/50 underline hover:text-black`}>
                Untick all
              </button>
            )}
          </fieldset>
        )}
      </div>
    );
  };

  return (
    <div className="flex flex-col gap-[24px] font-gotham text-paragraph text-black">
      <input type="hidden" name="zoneCount" value={zones.length} />
      {zones.length === 0 && <p className={`m-0 ${small} text-black/50`}>No zones yet: every country pays what is set under Everywhere else.</p>}
      {zones.map((z, i) => (
        <section key={z.id} aria-label={z.name || `Zone ${i + 1}`} className="flex flex-col gap-[14px] border-[0.5px] border-black/25 p-[12px] md:p-[18px]">
          <input type="hidden" name={`zoneKey_${i}`} value={z.key} />
          <div className="flex items-center justify-between gap-[12px]">
            <span className="min-w-0 truncate">{z.name || `New zone`}</span>
            <button type="button" onClick={() => setZones((all) => all.filter((x) => x.id !== z.id))} className={`${small} shrink-0 text-black/50 underline hover:text-black`}>
              Remove zone
            </button>
          </div>
          <div className="flex flex-col gap-[12px] md:flex-row">
            <label className={`flex flex-col gap-[6px] ${small} md:w-[220px]`}>
              Name
              <input name={`zoneName_${i}`} value={z.name} onChange={(e) => set(z.id, { name: e.target.value })} placeholder="e.g. Norway" required className={field} />
            </label>
            <label className={`flex flex-1 flex-col gap-[6px] ${small}`}>
              Countries
              <input name={`zoneCountries_${i}`} value={z.countries} onChange={(e) => set(z.id, { countries: e.target.value })} placeholder={z.regions.length ? "None: only the states below" : "e.g. Norway, or Sweden, Denmark, Finland"} required={z.regions.length === 0} className={field} />
              <span className="text-black/50">Separated by commas, in English. They are offered in the checkout.</span>
              {hasUS(z) && leftOut(z).length > 0 && <span className="text-black" role="status">All of the USA except {leftOut(z).join("; ")}.</span>}
            </label>
          </div>
          {/* Only where states make sense: a zone with the USA, one that has states, or a new one with no country yet. */}
          {(hasUS(z) || z.regions.length > 0 || !z.countries.trim()) ? states(z, i) : null}
          <Mode name={`zoneMode_${i}`} value={z.mode} onChange={(mode) => set(z.id, { mode })} />
          {z.mode === "flat" ? (
            <label className={`flex flex-col gap-[6px] ${small} md:max-w-[220px]`}>
              Price (kr)
              <input name={`zonePrice_${i}`} value={z.price} onChange={(e) => set(z.id, { price: e.target.value })} inputMode="decimal" placeholder="e.g. 89" required className={field} />
            </label>
          ) : (
            <Bands prefix={`zone${i}`} rows={z.rows} onChange={(rows) => set(z.id, { rows })} />
          )}
          <label className={`flex flex-col gap-[6px] ${small} md:max-w-[220px]`}>
            Free shipping from (kr)
            <input name={`zoneFreeFrom_${i}`} value={z.freeFrom} onChange={(e) => set(z.id, { freeFrom: e.target.value })} inputMode="decimal" placeholder="Never" className={field} />
            <span className="text-black/50">Leave empty for never.</span>
          </label>
        </section>
      ))}
      <button type="button" onClick={add} className="flex items-center justify-center gap-[8px] border border-dashed border-black/40 py-[14px] text-black transition-colors hover:border-black">
        <span aria-hidden className="text-[18px] leading-none">+</span> Add a zone
      </button>

      <section aria-label="Everywhere else" className="flex flex-col gap-[14px] border-[0.5px] border-black/25 p-[12px] md:p-[18px]">
        <span>Everywhere else</span>
        <span className={`${small} text-black/50`}>Countries we ship to that are in no zone above.</span>
        <Mode name="restMode" value={restMode} onChange={setRestMode} />
        {restMode === "flat" ? (
          <label className={`flex flex-col gap-[6px] ${small} md:max-w-[220px]`}>
            Price (kr)
            <input name="shipping" defaultValue={kroner(rest.shippingOre ?? 8_900)} inputMode="decimal" required className={field} />
          </label>
        ) : (
          <Bands prefix="rest" rows={restRows} onChange={setRestRows} />
        )}
        <label className={`flex flex-col gap-[6px] ${small} md:max-w-[220px]`}>
          Free shipping from (kr)
          <input name="freeShippingFrom" defaultValue={kroner(rest.freeShippingFromOre)} inputMode="decimal" placeholder="Never" className={field} />
          <span className="text-black/50">Leave empty for never.</span>
        </label>
      </section>
    </div>
  );
}
