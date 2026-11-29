"use client";

import { useState } from "react";
import type { Category } from "@/lib/categories";

/*
 * The list of categories, made to be obvious: one row each, with its English and its Norwegian
 * name, arrows to move it up or down (the shop lists them in this order), and a way to take it out.
 * A category with products in it says how many and cannot be taken out until they are moved; that
 * is checked again on the server. Nothing changes in the shop until Save is pressed.
 *
 * It posts numbered fields (catId_i, catEn_i, catNo_i) in the order shown; lib/categories.ts reads them.
 */
type Row = { key: string; id: string; en: string; no: string };

let n = 0;

export default function CategoryList({ categories, counts }: { categories: Category[]; counts: Record<string, number> }) {
  const [rows, setRows] = useState<Row[]>(() => categories.map((c) => ({ key: c.id, ...c })));
  const set = (key: string, patch: Partial<Row>) => setRows((all) => all.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  const move = (index: number, by: number) =>
    setRows((all) => {
      const to = index + by;
      if (to < 0 || to >= all.length) return all;
      const next = [...all];
      [next[index], next[to]] = [next[to], next[index]];
      return next;
    });
  const add = () => setRows((all) => [...all, { key: `new-${Date.now()}-${n++}`, id: "", en: "", no: "" }]);
  const remove = (key: string) => setRows((all) => all.filter((r) => r.key !== key));

  const field = "w-full border border-black/20 bg-transparent p-[12px] font-gotham text-paragraph text-black outline-none placeholder:text-black/50 focus:border-black/60";
  const arrow = "flex h-[36px] w-[36px] items-center justify-center border border-black/20 text-black transition-colors hover:border-black disabled:opacity-25 disabled:hover:border-black/20";

  return (
    <div className="flex flex-col gap-[12px] font-gotham text-paragraph text-black">
      <input type="hidden" name="catCount" value={rows.length} />
      {rows.map((row, i) => {
        const products = row.id ? (counts[row.id] ?? 0) : 0;
        return (
          <div key={row.key} className="flex flex-col gap-[12px] border-[0.5px] border-black/25 p-[12px] md:flex-row md:items-end md:p-[18px]">
            <input type="hidden" name={`catId_${i}`} value={row.id} />
            <div className="flex shrink-0 gap-[6px] md:flex-col">
              <button type="button" onClick={() => move(i, -1)} disabled={i === 0} aria-label={`Move ${row.en || "this category"} up`} className={arrow}>
                ↑
              </button>
              <button type="button" onClick={() => move(i, 1)} disabled={i === rows.length - 1} aria-label={`Move ${row.en || "this category"} down`} className={arrow}>
                ↓
              </button>
            </div>
            <label className="flex min-w-0 flex-1 flex-col gap-[6px] text-[11px] leading-normal text-black">
              English
              <input name={`catEn_${i}`} value={row.en} onChange={(e) => set(row.key, { en: e.target.value })} required maxLength={40} placeholder="e.g. Dresses" className={field} />
            </label>
            <label className="flex min-w-0 flex-1 flex-col gap-[6px] text-[11px] leading-normal text-black">
              Norsk
              <input name={`catNo_${i}`} value={row.no} onChange={(e) => set(row.key, { no: e.target.value })} required maxLength={40} placeholder="f.eks. Kjoler" className={field} />
            </label>
            <div className="flex shrink-0 items-center justify-between gap-[12px] md:w-[150px] md:flex-col md:items-end md:justify-end md:gap-[6px]">
              <span className="text-[11px] leading-normal text-black/50">{!row.id ? "New" : products === 0 ? "No products" : `${products} product${products === 1 ? "" : "s"}`}</span>
              {products > 0 ? (
                <span className="text-right text-[11px] leading-normal text-black/50">Move {products === 1 ? "it" : "them"} elsewhere to remove this</span>
              ) : (
                <button type="button" onClick={() => remove(row.key)} disabled={rows.length === 1} className="text-[11px] leading-normal text-black/50 underline hover:text-black disabled:no-underline disabled:opacity-40">
                  Remove
                </button>
              )}
            </div>
          </div>
        );
      })}
      <button type="button" onClick={add} className="flex items-center justify-center gap-[8px] border border-dashed border-black/40 py-[14px] text-black transition-colors hover:border-black">
        <span aria-hidden className="text-[18px] leading-none">+</span> Add a category
      </button>
    </div>
  );
}
