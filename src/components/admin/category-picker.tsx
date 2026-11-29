"use client";

import { useState } from "react";
import { addCategory } from "@/app/admin/(app)/categories/actions";
import type { Category } from "@/lib/categories";

/*
 * Which categories a product is in: a list to tick, as many as fit, with the ones under a main
 * category indented beneath it. Ticking "Bags" under "+" is enough: the shop shows the piece under
 * "+" too. "+ New category" is right under the list: two names, where it goes, Add, and the new
 * category exists and is ticked, without leaving the product or losing what has been typed on it.
 * Renaming and reordering are on the Categories page, linked from here.
 *
 * It posts `categories` once per tick (the ids). The boxes for a new one belong to no form, so
 * pressing Enter in them adds the category and never saves the product by accident.
 */
export default function CategoryPicker({ categories, values }: { categories: Category[]; values: string[] }) {
  const [list, setList] = useState(categories);
  const [ticked, setTicked] = useState<string[]>(() => values.filter((v) => categories.some((c) => c.id === v)));
  const [adding, setAdding] = useState(false);
  const [en, setEn] = useState("");
  const [no, setNo] = useState("");
  const [under, setUnder] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const toggle = (id: string) => setTicked((all) => (all.includes(id) ? all.filter((x) => x !== id) : [...all, id]));
  const add = async () => {
    if (busy) return;
    if (!en.trim() || !no.trim()) return setError("Give it a name in both languages, so neither shop shows the other one.");
    setBusy(true);
    setError(null);
    try {
      const result = await addCategory({ en, no, parent: under });
      if (!result.ok) return setError(result.error);
      setList(result.categories);
      setTicked((all) => [...all, result.id]);
      setEn("");
      setNo("");
      setUnder("");
      setAdding(false);
    } catch {
      setError("The category could not be added. Check the connection and try again; nothing else on this page is lost.");
    } finally {
      setBusy(false);
    }
  };
  const onEnter = (e: React.KeyboardEvent) => {
    if (e.key !== "Enter") return;
    e.preventDefault();
    void add();
  };

  const field = "w-full border border-black/20 bg-transparent p-[12px] font-gotham text-paragraph text-black outline-none placeholder:text-black/50 focus:border-black/60";
  const parentOf = (c: Category) => (c.parent ? list.find((p) => p.id === c.parent) : undefined);
  return (
    <fieldset className="m-0 flex min-w-0 flex-col gap-[8px] border-0 p-0 font-gotham text-paragraph text-black">
      <legend className="mb-[6px] p-0 text-[11px] leading-normal text-black">Categories</legend>
      <div className="flex flex-col border border-black/20 px-[12px] py-[6px]">
        {list.map((c) => {
          const parent = parentOf(c);
          // A main category is found through what is ticked under it as well.
          const through = !c.parent && !ticked.includes(c.id) && list.some((x) => x.parent === c.id && ticked.includes(x.id));
          return (
            <label key={c.id} className={`flex min-h-[40px] cursor-pointer items-center gap-[10px] ${parent ? "pl-[28px]" : ""}`}>
              <input type="checkbox" name="categories" value={c.id} checked={ticked.includes(c.id)} onChange={() => toggle(c.id)} className="h-[18px] w-[18px] shrink-0 accent-black" />
              <span className="min-w-0 truncate">{c.en}</span>
              {through && <span className="shrink-0 text-[11px] leading-normal text-black/50">shown here too</span>}
            </label>
          );
        })}
      </div>
      {ticked.length === 0 && (
        <span className="text-[11px] leading-normal text-[#b00020]" role="status">
          Tick at least one, so customers can find it in the shop.
        </span>
      )}
      {adding ? (
        <div className="flex flex-col gap-[10px] border-[0.5px] border-black/25 p-[12px]">
          <span className="text-[11px] leading-normal text-black">New category</span>
          <div className="flex flex-col gap-[8px] sm:flex-row">
            <input value={en} onChange={(e) => setEn(e.target.value)} onKeyDown={onEnter} placeholder="English, e.g. Bags" aria-label="New category, English name" maxLength={40} autoFocus className={field} />
            <input value={no} onChange={(e) => setNo(e.target.value)} onKeyDown={onEnter} placeholder="Norsk, f.eks. Vesker" aria-label="New category, Norwegian name" maxLength={40} className={field} />
          </div>
          <label className="flex flex-col gap-[6px] text-[11px] leading-normal text-black">
            Under
            <select value={under} onChange={(e) => setUnder(e.target.value)} className="h-[44px] border border-black/20 bg-transparent px-[10px] font-gotham text-paragraph text-black outline-none focus:border-black/60">
              <option value="">Nothing (a main category)</option>
              {list
                .filter((c) => !c.parent)
                .map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.en}
                  </option>
                ))}
            </select>
          </label>
          {error && (
            <span role="alert" className="text-[11px] leading-normal text-[#b00020]">
              {error}
            </span>
          )}
          <div className="flex items-center gap-[14px]">
            <button type="button" onClick={add} disabled={busy} className="bg-black px-[18px] py-[10px] text-white transition-opacity hover:opacity-80 disabled:opacity-50">
              {busy ? "Adding…" : "Add"}
            </button>
            <button type="button" onClick={() => { setAdding(false); setError(null); }} className="text-[11px] leading-normal text-black/50 underline hover:text-black">
              Cancel
            </button>
          </div>
        </div>
      ) : (
        <span className="flex flex-wrap gap-x-[14px] gap-y-[4px] text-[11px] leading-normal">
          <button type="button" onClick={() => setAdding(true)} className="text-black underline underline-offset-4 hover:opacity-60">
            + New category
          </button>
          <a href="/admin/categories" target="_blank" rel="noreferrer" className="text-black/50 underline hover:text-black">
            Rename, reorder or group
          </a>
        </span>
      )}
    </fieldset>
  );
}
