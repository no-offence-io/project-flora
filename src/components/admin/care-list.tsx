"use client";

import { useState, type ReactNode } from "react";
import { Input, Labelled, QUIET_NORWEGIAN } from "@/components/admin/ui";
import { MAX_CARE_LENGTH, MAX_CARE_ROWS, NO_SYMBOL } from "@/lib/care";

/*
 * A product's care lines (the small row under Add To Cart), as many as wanted: each line is a
 * symbol, picked from all of them, and its text. "+ Add a care line" adds one, Remove takes one
 * out, the arrows move one up or down. Nothing changes in the shop until the product is saved.
 *
 * Picking a symbol writes its standard words in the box, unless she has written words of her own
 * there; she can change them. Left as the standard words, the line follows them in both languages
 * (the save action keeps no text for it, see lib/care.ts).
 *
 * It posts careSet (the list was on the form, so an empty one means "none" and not "never
 * chosen"), careCount, and per line i in the order shown careKey_i, careIcon_i and
 * careText_i.en/.no. A line taken out is simply not posted.
 */

/** A symbol to pick: its standard words, and the symbol drawn (by the server, where the drawings live). */
export type CareChoice = { id: string; en: string; no: string; icon: ReactNode };
export type CareLine = { key: string; icon: string; en: string; no: string };
type Row = CareLine & { id: string };

let n = 0;
const nid = () => `care${Date.now().toString(36)}${n++}`;

export default function CareList({ saved, choices }: { saved: CareLine[]; choices: CareChoice[] }) {
  const [rows, setRows] = useState<Row[]>(() => saved.map((line) => ({ ...line, id: line.key || nid() })));
  const words = (icon: string) => choices.find((c) => c.id === icon) ?? { en: "", no: "" };
  const change = (id: string, to: (row: Row) => Row) => setRows((all) => all.map((r) => (r.id === id ? to(r) : r)));
  // Words she has not touched follow the symbol; words of her own stay.
  const pick = (id: string, icon: string) => change(id, (r) => ({ ...r, icon, en: !r.en.trim() || r.en.trim() === words(r.icon).en ? words(icon).en : r.en }));
  const move = (from: number, to: number) =>
    setRows((all) => {
      if (to < 0 || to >= all.length) return all;
      const next = [...all];
      const [row] = next.splice(from, 1);
      next.splice(to, 0, row);
      return next;
    });
  const small = "font-gotham text-[11px] leading-normal";
  const tool = `flex h-[36px] min-w-[36px] items-center justify-center px-[8px] ${small} text-black/60 transition-colors hover:text-black disabled:opacity-25`;
  const symbol = (on: boolean) => `flex h-[40px] min-w-[40px] items-center justify-center border px-[4px] transition-colors ${on ? "border-black bg-black text-white" : "border-black/20 text-black hover:border-black"}`;
  const full = rows.length >= MAX_CARE_ROWS;

  return (
    <div className="flex flex-col gap-[18px]" data-care-list>
      <input type="hidden" name="careSet" value="1" />
      <input type="hidden" name="careCount" value={rows.length} />
      {rows.length === 0 ? <p className={`${small} text-black/60`}>No care lines: this product shows none under Add To Cart.</p> : null}
      {rows.map((row, i) => {
        const standard = row.icon !== NO_SYMBOL && row.en.trim() === words(row.icon).en;
        return (
          <section key={row.id} aria-label={`Care line ${i + 1}`} data-care-row className="flex flex-col gap-[14px] border-t border-black/25 pt-[18px]">
            <div className="flex items-center justify-between gap-[12px]">
              <span className={`${small} text-black/50`}>Line {i + 1}</span>
              <div className="flex items-center gap-[2px]">
                <button type="button" aria-label={`Move care line ${i + 1} up`} title="Move up" disabled={i === 0} onClick={() => move(i, i - 1)} className={tool}>
                  ↑
                </button>
                <button type="button" aria-label={`Move care line ${i + 1} down`} title="Move down" disabled={i === rows.length - 1} onClick={() => move(i, i + 1)} className={tool}>
                  ↓
                </button>
                <button type="button" aria-label={`Remove care line ${i + 1}`} onClick={() => setRows((all) => all.filter((r) => r.id !== row.id))} className={`${tool} underline`}>
                  Remove
                </button>
              </div>
            </div>
            <input type="hidden" name={`careKey_${i}`} value={row.key} />
            <input type="hidden" name={`careIcon_${i}`} value={row.icon} />
            <div className="flex flex-col gap-[6px]">
              <span className={`${small} text-black`}>Symbol</span>
              <div role="group" aria-label={`Symbol for care line ${i + 1}`} className="flex flex-wrap gap-[4px]">
                {choices.map((c) => (
                  <button key={c.id} type="button" data-symbol={c.id} aria-pressed={row.icon === c.id} aria-label={c.en} title={c.en} onClick={() => pick(row.id, c.id)} className={symbol(row.icon === c.id)}>
                    {c.icon}
                  </button>
                ))}
                <button type="button" data-symbol={NO_SYMBOL} aria-pressed={row.icon === NO_SYMBOL} title="A line without a symbol" onClick={() => pick(row.id, NO_SYMBOL)} className={`${symbol(row.icon === NO_SYMBOL)} ${small} px-[8px]`}>
                  None
                </button>
              </div>
            </div>
            <div className="flex min-w-0 flex-col gap-[12px] md:flex-row md:gap-[24px]">
              <Labelled label="Text" className="flex-1">
                <Input name={`careText_${i}.en`} value={row.en} maxLength={MAX_CARE_LENGTH} onChange={(e) => change(row.id, (r) => ({ ...r, en: e.target.value }))} placeholder={row.icon === NO_SYMBOL ? "For example: Keep away from water" : words(row.icon).en} />
              </Labelled>
              <div className={QUIET_NORWEGIAN}>
                <Labelled label="Text, Norsk">
                  <Input name={`careText_${i}.no`} defaultValue={row.no} maxLength={MAX_CARE_LENGTH} placeholder={standard ? words(row.icon).no : "Leave empty to show the English"} />
                </Labelled>
              </div>
            </div>
          </section>
        );
      })}
      <button
        type="button"
        disabled={full}
        onClick={() => setRows((all) => (all.length >= MAX_CARE_ROWS ? all : [...all, { id: nid(), key: "", icon: NO_SYMBOL, en: "", no: "" }]))}
        className="flex items-center justify-center gap-[8px] border border-dashed border-black/40 py-[14px] font-gotham text-paragraph text-black transition-colors hover:border-black disabled:opacity-40"
      >
        <span aria-hidden className="text-[18px] leading-none">+</span> Add a care line
      </button>
      {full ? <p className={`${small} text-black/60`}>That is the most a product can show ({MAX_CARE_ROWS}).</p> : null}
    </div>
  );
}
