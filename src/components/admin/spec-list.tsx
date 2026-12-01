"use client";

import { useState } from "react";
import { getText, type LocalizedString } from "@/lib/admin/localized";
import { Bilingual, Checkbox, Labelled, QUIET_NORWEGIAN } from "@/components/admin/ui";
import GrowingText from "@/components/admin/growing-text";

/*
 * The rows of the details list under a product's price (material, fit, care…), as many as wanted:
 * "+ Add a row" adds one, Remove takes one out, the arrows move one up or down. Nothing changes in
 * the shop until the product is saved.
 *
 * It posts what the save action has always read: specCount, and per row i in the order shown
 * specKey_i, specLabel_i.en/.no, specValue_i.en/.no, specEmphasis_i, specExpandable_i and
 * specHideOnMobile_i. A row taken out is simply not posted, and so not saved; a row with no label
 * is left out by the action.
 */

export type SavedSpec = { _key: string; label?: LocalizedString; value?: LocalizedString; emphasis?: boolean; expandable?: boolean; hideOnMobile?: boolean };
type Row = { id: string; spec: SavedSpec | null };

let n = 0;
const nid = () => `spec${Date.now().toString(36)}${n++}`;

export default function SpecList({ saved }: { saved: SavedSpec[] }) {
  const [rows, setRows] = useState<Row[]>(() => saved.map((spec) => ({ id: spec._key || nid(), spec })));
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

  return (
    <>
      <input type="hidden" name="specCount" value={rows.length} />
      {rows.map(({ id, spec }, i) => (
        <section key={id} aria-label={`Row ${i + 1}`} className="flex flex-col gap-[18px] border-t border-black/25 pt-[18px]">
          <div className="flex items-center justify-between gap-[12px]">
            <span className={`${small} text-black/50`}>Row {i + 1}</span>
            <div className="flex items-center gap-[2px]">
              <button type="button" aria-label={`Move row ${i + 1} up`} title="Move up" disabled={i === 0} onClick={() => move(i, i - 1)} className={tool}>
                ↑
              </button>
              <button type="button" aria-label={`Move row ${i + 1} down`} title="Move down" disabled={i === rows.length - 1} onClick={() => move(i, i + 1)} className={tool}>
                ↓
              </button>
              <button type="button" aria-label={`Remove row ${i + 1}`} onClick={() => setRows((all) => all.filter((r) => r.id !== id))} className={`${tool} underline`}>
                Remove
              </button>
            </div>
          </div>
          <input type="hidden" name={`specKey_${i}`} value={spec?._key ?? ""} />
          <Bilingual quietNorwegian name={`specLabel_${i}`} label="Label" en={getText(spec?.label, "en")} no={getText(spec?.label, "no")} />
          {/* The value grows to show all of a long text. */}
          <div className="flex min-w-0 flex-col gap-[12px] md:flex-row md:gap-[24px]">
            <Labelled label="Value" className="flex-1">
              <GrowingText name={`specValue_${i}.en`} defaultValue={getText(spec?.value, "en")} />
            </Labelled>
            <div className={QUIET_NORWEGIAN}>
              <Labelled label="Value, Norsk">
                <GrowingText name={`specValue_${i}.no`} defaultValue={getText(spec?.value, "no")} placeholder="Leave empty to show the English" />
              </Labelled>
            </div>
          </div>
          <div className="flex flex-col gap-[12px] md:flex-row md:flex-wrap md:gap-x-[24px]">
            <Checkbox name={`specEmphasis_${i}`} label="Highlight" defaultChecked={spec?.emphasis ?? false} />
            <Checkbox name={`specExpandable_${i}`} label="Collapsible on mobile" defaultChecked={spec?.expandable ?? false} />
            <Checkbox name={`specHideOnMobile_${i}`} label="Hide on mobile" defaultChecked={spec?.hideOnMobile ?? false} />
          </div>
        </section>
      ))}
      <button type="button" onClick={() => setRows((all) => [...all, { id: nid(), spec: null }])} className="flex items-center justify-center gap-[8px] border border-dashed border-black/40 py-[14px] font-gotham text-paragraph text-black transition-colors hover:border-black">
        <span aria-hidden className="text-[18px] leading-none">+</span> Add a row
      </button>
    </>
  );
}
