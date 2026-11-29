"use client";

import { useState } from "react";
import type { Category } from "@/lib/categories";

/*
 * The list of categories, made to be obvious: one row each, with its English and its Norwegian
 * name, arrows to move it up or down (the shop lists them in this order), and a way to take it out.
 * A category with products in it says how many and cannot be taken out until they are moved; that
 * is checked again on the server. Nothing changes in the shop until Save is pressed.
 *
 * A category can sit under another one ("Bags" under "+"): the "Under" choice on its row. It is then
 * shown indented beneath it, and its arrows move it among the others under the same one. A category
 * that has others under it stays at the top level (one level deep, no more), and its arrows move it
 * with everything under it.
 *
 * It posts numbered fields in the order shown: catKey_i (the row), catParent_i (the row it is under),
 * catId_i, catEn_i, catNo_i; lib/categories.ts reads them.
 */
type Row = { key: string; id: string; en: string; no: string; parent: string };

let n = 0;

/** Each top-level row followed by the rows under it: the order the list is shown, posted and stored in. */
function grouped(rows: Row[]): Row[] {
  const keys = new Set(rows.map((r) => r.key));
  const top = rows.filter((r) => !r.parent || !keys.has(r.parent));
  return top.flatMap((t) => [{ ...t, parent: "" }, ...rows.filter((r) => r.parent === t.key && r.key !== t.key)]);
}

export default function CategoryList({ categories, counts }: { categories: Category[]; counts: Record<string, number> }) {
  const [rows, setRows] = useState<Row[]>(() => grouped(categories.map((c) => ({ key: c.id, id: c.id, en: c.en, no: c.no, parent: c.parent ?? "" }))));
  const set = (key: string, patch: Partial<Row>) => setRows((all) => all.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  const hasChildren = (key: string) => rows.some((r) => r.parent === key);

  /** Moves a row past its neighbour at the same level; a top-level row takes the ones under it along. */
  const move = (key: string, by: -1 | 1) =>
    setRows((all) => {
      const row = all.find((r) => r.key === key);
      if (!row) return all;
      if (row.parent) {
        const siblings = all.filter((r) => r.parent === row.parent);
        const at = siblings.findIndex((r) => r.key === key);
        const other = siblings[at + by];
        if (!other) return all;
        const next = [...all];
        const i = next.findIndex((r) => r.key === key);
        const j = next.findIndex((r) => r.key === other.key);
        [next[i], next[j]] = [next[j], next[i]];
        return next;
      }
      const groups = all.filter((r) => !r.parent).map((t) => [t, ...all.filter((r) => r.parent === t.key)]);
      const at = groups.findIndex((g) => g[0].key === key);
      const to = at + by;
      if (to < 0 || to >= groups.length) return all;
      [groups[at], groups[to]] = [groups[to], groups[at]];
      return groups.flat();
    });
  /** Puts a row under another (at the end of those already there), or back at the top level (at the end of the list). */
  const placeUnder = (key: string, parent: string) =>
    setRows((all) => {
      const row = all.find((r) => r.key === key);
      if (!row) return all;
      const rest = all.filter((r) => r.key !== key);
      const moved = { ...row, parent };
      if (!parent) return grouped([...rest, moved]);
      const lastOfGroup = rest.reduce((last, r, i) => (r.key === parent || r.parent === parent ? i : last), -1);
      return grouped([...rest.slice(0, lastOfGroup + 1), moved, ...rest.slice(lastOfGroup + 1)]);
    });
  const add = (parent = "") => {
    const row = { key: `new-${Date.now()}-${n++}`, id: "", en: "", no: "", parent };
    setRows((all) => {
      if (!parent) return [...all, row];
      const lastOfGroup = all.reduce((last, r, i) => (r.key === parent || r.parent === parent ? i : last), -1);
      return [...all.slice(0, lastOfGroup + 1), row, ...all.slice(lastOfGroup + 1)];
    });
  };
  // Taking out a category that has others under it leaves those at the top level.
  const remove = (key: string) => setRows((all) => grouped(all.filter((r) => r.key !== key).map((r) => (r.parent === key ? { ...r, parent: "" } : r))));

  const field = "w-full border border-black/20 bg-transparent p-[12px] font-gotham text-paragraph text-black outline-none placeholder:text-black/50 focus:border-black/60";
  const arrow = "flex h-[36px] w-[36px] items-center justify-center border border-black/20 text-black transition-colors hover:border-black disabled:opacity-25 disabled:hover:border-black/20";
  const small = "text-[11px] leading-normal";

  return (
    <div className="flex flex-col gap-[12px] font-gotham text-paragraph text-black">
      <input type="hidden" name="catCount" value={rows.length} />
      {rows.map((row, i) => {
        const products = row.id ? (counts[row.id] ?? 0) : 0;
        const level = row.parent ? rows.filter((r) => r.parent === row.parent) : rows.filter((r) => !r.parent);
        const at = level.findIndex((r) => r.key === row.key);
        const parents = rows.filter((r) => !r.parent && r.key !== row.key);
        const name = row.en || "this category";
        const children = hasChildren(row.key);
        return (
          <div key={row.key} className={`flex flex-col gap-[12px] border-[0.5px] border-black/25 p-[12px] md:p-[18px] ${row.parent ? "ml-[24px] border-l-2 border-l-black/40 md:ml-[48px]" : ""}`}>
            <input type="hidden" name={`catKey_${i}`} value={row.key} />
            <input type="hidden" name={`catParent_${i}`} value={row.parent} />
            <input type="hidden" name={`catId_${i}`} value={row.id} />
            <div className="flex flex-col gap-[12px] md:flex-row md:items-end">
              <div className="flex shrink-0 gap-[6px] md:flex-col">
                <button type="button" onClick={() => move(row.key, -1)} disabled={at <= 0} aria-label={`Move ${name} up`} className={arrow}>
                  ↑
                </button>
                <button type="button" onClick={() => move(row.key, 1)} disabled={at === level.length - 1} aria-label={`Move ${name} down`} className={arrow}>
                  ↓
                </button>
              </div>
              <label className={`flex min-w-0 flex-1 flex-col gap-[6px] ${small} text-black`}>
                English
                <input name={`catEn_${i}`} value={row.en} onChange={(e) => set(row.key, { en: e.target.value })} required maxLength={40} placeholder={row.parent ? "e.g. Bags" : "e.g. Dresses"} className={field} />
              </label>
              <label className={`flex min-w-0 flex-1 flex-col gap-[6px] ${small} text-black`}>
                Norsk
                <input name={`catNo_${i}`} value={row.no} onChange={(e) => set(row.key, { no: e.target.value })} required maxLength={40} placeholder={row.parent ? "f.eks. Vesker" : "f.eks. Kjoler"} className={field} />
              </label>
              <div className="flex shrink-0 items-center justify-between gap-[12px] md:w-[150px] md:flex-col md:items-end md:justify-end md:gap-[6px]">
                <span className={`${small} text-black/50`}>{!row.id ? "New" : products === 0 ? "No products" : `${products} product${products === 1 ? "" : "s"}`}</span>
                {products > 0 ? (
                  <span className={`text-right ${small} text-black/50`}>Move {products === 1 ? "it" : "them"} elsewhere to remove this</span>
                ) : (
                  <button type="button" onClick={() => remove(row.key)} disabled={rows.length === 1} className={`${small} text-black/50 underline hover:text-black disabled:no-underline disabled:opacity-40`}>
                    Remove
                  </button>
                )}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-x-[18px] gap-y-[8px]">
              {children ? (
                <span className={`${small} text-black/50`}>Has categories under it, so it stays at the top.</span>
              ) : (
                <label className={`flex items-center gap-[8px] ${small} text-black`}>
                  Under
                  <select value={row.parent} onChange={(e) => placeUnder(row.key, e.target.value)} aria-label={`Put ${name} under another category`} className="h-[36px] min-w-[160px] border border-black/20 bg-transparent px-[8px] font-gotham text-paragraph text-black outline-none focus:border-black/60">
                    <option value="">Nothing (a main category)</option>
                    {parents.map((p) => (
                      <option key={p.key} value={p.key}>
                        {p.en || "New category"}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              {!row.parent && (
                <button type="button" onClick={() => add(row.key)} className={`${small} text-black underline underline-offset-4 hover:opacity-60`}>
                  + Add one under {row.en || "it"}
                </button>
              )}
            </div>
          </div>
        );
      })}
      <button type="button" onClick={() => add()} className="flex items-center justify-center gap-[8px] border border-dashed border-black/40 py-[14px] text-black transition-colors hover:border-black">
        <span aria-hidden className="text-[18px] leading-none">+</span> Add a category
      </button>
    </div>
  );
}
