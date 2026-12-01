"use client";

import { useState } from "react";
import { flushSync } from "react-dom";
import ShowWhen from "@/components/admin/show-when";
import { Input, Labelled } from "@/components/admin/ui";
import { isTailoredWord, SIZE_LABEL, splitSizes, tidySize } from "@/lib/admin/size-labels";

/*
 * The sizes of a sized product, one row each with its own stock. Several can be typed in one box at
 * once ("xxs, xs, s, m, l"): at the comma they become a row each. "+ Add a size" adds a row, Remove
 * takes one out (nothing changes in the shop until the product is saved), and the arrows set the
 * order the shop shows them in.
 *
 * A size can have a price of its own (the A5 notebook dearer than the A6); empty is the product's
 * price. The shop then shows the price of the size chosen.
 *
 * It posts what the save action has always read: sizeCount, and per row i sizeKey_i, sizeLabel_i,
 * sizeStock_i and sizePrice_i. The action checks the names again and splits any commas the same way.
 */

export type SavedSize = { _key: string; label?: string; stock?: number; priceOre?: number | null };
type Row = { id: string; key: string; label: string; stock: string; price: string };
const kroner = (ore?: number | null) => (typeof ore === "number" && ore > 0 ? String(ore / 100).replace(".", ",") : "");

let n = 0;
const nid = () => `size${Date.now().toString(36)}${n++}`;
const blank = (): Row => ({ id: nid(), key: "", label: "", stock: "0", price: "" });

export default function SizeList({ saved, counted, productPriceOre }: { saved: SavedSize[]; /** Stock is counted, so each size shows its stock. */ counted: boolean; /** The product's price as saved, shown as what an empty size price means. */ productPriceOre: number | null }) {
  const [rows, setRows] = useState<Row[]>(() => (saved.length ? saved.map((s) => ({ id: s._key || nid(), key: s._key, label: s.label ?? "", stock: String(s.stock ?? 0), price: kroner(s.priceOre) })) : [blank()]));
  const set = (id: string, patch: Partial<Row>) => setRows((all) => all.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  // A comma typed or pasted: the row keeps the first size, and the others follow as rows of their own.
  const typeLabel = (row: Row, value: string) => {
    if (!/[,;\n]/.test(value)) return set(row.id, { label: value });
    const [first = "", ...more] = splitSizes(value);
    const added = more.map((label) => ({ ...blank(), label, stock: row.stock }));
    // "s, " ends in a comma: an empty row is ready for the next one, with the cursor in it.
    const next = /[,;\n]\s*$/.test(value) ? blank() : null;
    // Drawn at once, so the cursor is in the new row before the next key arrives.
    flushSync(() =>
      setRows((all) => {
        const i = all.findIndex((r) => r.id === row.id);
        return [...all.slice(0, i), { ...all[i], label: first }, ...added, ...(next ? [next] : []), ...all.slice(i + 1)];
      }),
    );
    if (next) document.querySelector<HTMLInputElement>(`input[data-row="${next.id}"]`)?.focus();
  };
  // A comma or Enter typed in a size box goes on to the next size, in a row of its own; Enter would otherwise save the whole product.
  const onKey = (row: Row) => (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== "," && e.key !== ";" && e.key !== "Enter") return;
    e.preventDefault();
    if (!row.label.trim()) return;
    const i = rows.findIndex((r) => r.id === row.id);
    const after = rows[i + 1];
    // Into the empty row below if there is one, else a new one.
    if (after && !after.label.trim()) return document.querySelector<HTMLInputElement>(`input[data-row="${after.id}"]`)?.focus();
    const fresh = { ...blank(), stock: row.stock };
    flushSync(() => setRows((all) => { const j = all.findIndex((r) => r.id === row.id); return [...all.slice(0, j), { ...all[j], label: tidySize(all[j].label) }, fresh, ...all.slice(j + 1)]; }));
    document.querySelector<HTMLInputElement>(`input[data-row="${fresh.id}"]`)?.focus();
  };
  const move = (from: number, to: number) =>
    setRows((all) => {
      if (to < 0 || to >= all.length) return all;
      const next = [...all];
      const [row] = next.splice(from, 1);
      next.splice(to, 0, row);
      return next;
    });
  const seen = new Map<string, number>();
  const small = "font-gotham text-[11px] leading-normal";
  const tool = `flex h-[44px] min-w-[32px] items-center justify-center px-[4px] ${small} text-black/60 transition-colors hover:text-black disabled:opacity-25`;

  return (
    <div className="flex flex-col gap-[12px]">
      <input type="hidden" name="sizeCount" value={rows.length} />
      <span className={`${small} text-black/50`}>One size per row. Type several with commas (XS, S, M, L) and they get a row each. Empty rows are left out. A size that costs something else than the product gets its own price; leave the price empty for the product&apos;s.</span>
      {rows.map((r, i) => {
        const label = tidySize(r.label);
        const twice = label && seen.has(label.toLowerCase());
        if (label) seen.set(label.toLowerCase(), i);
        const problem = !label ? null : isTailoredWord(label) ? "Tailored is the tick above, not a size. This row is left out." : twice ? `${label} is already above. One of them is left out.` : !SIZE_LABEL.test(label) ? "Letters, numbers, space and . / - only, up to 20." : null;
        return (
          <div key={r.id} className="flex min-w-0 flex-col gap-[4px]">
            <div className="flex min-w-0 flex-wrap items-end gap-[8px]">
              <input type="hidden" name={`sizeKey_${i}`} value={r.key} />
              <Labelled label={`Size ${i + 1}`} className="min-w-[90px] flex-1">
                <Input name={`sizeLabel_${i}`} data-row={r.id} value={r.label} onChange={(e) => typeLabel(r, e.target.value)} onKeyDown={onKey(r)} enterKeyHint="next" onBlur={() => set(r.id, { label: tidySize(r.label) })} placeholder={i === 0 ? "e.g. S, or XS, S, M, L" : "e.g. M"} autoCapitalize="characters" autoCorrect="off" spellCheck={false} />
              </Labelled>
              <Labelled label="Price (kr)" className="w-[100px]">
                <Input name={`sizePrice_${i}`} inputMode="decimal" value={r.price} onChange={(e) => set(r.id, { price: e.target.value })} placeholder={productPriceOre ? kroner(productPriceOre) : "Same"} pattern="\s*(\d[\d\s]*([.,]\d{1,2})?)?\s*" aria-label={`Price for size ${label || i + 1}, in kroner; empty for the product's price`} title="An amount in kroner, e.g. 450, or empty for the product's price" />
              </Labelled>
              <ShowWhen field="trackStock" values={["on"]} initial={counted}>
                <Labelled label="In stock" className="w-[80px]">
                  <Input name={`sizeStock_${i}`} type="number" min={0} step={1} value={r.stock} onChange={(e) => set(r.id, { stock: e.target.value })} />
                </Labelled>
              </ShowWhen>
              <button type="button" aria-label={`Move size ${label || i + 1} up`} title="Move up" disabled={i === 0} onClick={() => move(i, i - 1)} className={tool}>
                ↑
              </button>
              <button type="button" aria-label={`Move size ${label || i + 1} down`} title="Move down" disabled={i === rows.length - 1} onClick={() => move(i, i + 1)} className={tool}>
                ↓
              </button>
              <button type="button" aria-label={`Remove size ${label || i + 1}`} onClick={() => setRows((all) => (all.length > 1 ? all.filter((x) => x.id !== r.id) : [blank()]))} className={`${tool} underline`}>
                Remove
              </button>
            </div>
            {problem && <span className={`${small} text-[#b00020]`}>{problem}</span>}
          </div>
        );
      })}
      <button type="button" onClick={() => setRows((all) => [...all, blank()])} className="flex items-center justify-center gap-[8px] border border-dashed border-black/40 py-[12px] font-gotham text-paragraph text-black transition-colors hover:border-black">
        <span aria-hidden className="text-[18px] leading-none">+</span> Add a size
      </button>
    </div>
  );
}
