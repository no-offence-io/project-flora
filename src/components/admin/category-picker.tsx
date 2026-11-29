"use client";

import { useState } from "react";
import { addCategory } from "@/app/admin/(app)/categories/actions";
import type { Category } from "@/lib/categories";

/*
 * Which category a product is in, with "+ New category" right under it: two names, Add, and the new
 * category exists and is chosen, without leaving the product or losing what has been typed on it.
 * Renaming and reordering are on the Categories page, linked from here.
 *
 * It posts one field, `category` (the id). The two name boxes belong to no form, so pressing Enter
 * in them adds the category and never saves the product by accident.
 */
export default function CategoryPicker({ categories, value }: { categories: Category[]; value: string }) {
  const [list, setList] = useState(categories);
  const [chosen, setChosen] = useState(value);
  const [adding, setAdding] = useState(false);
  const [en, setEn] = useState("");
  const [no, setNo] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const add = async () => {
    if (busy) return;
    if (!en.trim() || !no.trim()) return setError("Give it a name in both languages, so neither shop shows the other one.");
    setBusy(true);
    setError(null);
    try {
      const result = await addCategory({ en, no });
      if (!result.ok) return setError(result.error);
      setList(result.categories);
      setChosen(result.id);
      setEn("");
      setNo("");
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
  return (
    <div className="flex min-w-0 flex-col gap-[8px] font-gotham text-paragraph text-black">
      <label className="flex min-w-0 flex-col gap-[6px]">
        <span className="text-[11px] leading-normal text-black">Category</span>
        <select name="category" value={chosen} onChange={(e) => setChosen(e.target.value)} required className={`${field} appearance-none rounded-none`}>
          <option value="" disabled>
            Choose…
          </option>
          {list.map((c) => (
            <option key={c.id} value={c.id}>
              {c.en}
            </option>
          ))}
        </select>
      </label>
      {adding ? (
        <div className="flex flex-col gap-[10px] border-[0.5px] border-black/25 p-[12px]">
          <span className="text-[11px] leading-normal text-black">New category</span>
          <div className="flex flex-col gap-[8px] sm:flex-row">
            <input value={en} onChange={(e) => setEn(e.target.value)} onKeyDown={onEnter} placeholder="English, e.g. Bags" aria-label="New category, English name" maxLength={40} autoFocus className={field} />
            <input value={no} onChange={(e) => setNo(e.target.value)} onKeyDown={onEnter} placeholder="Norsk, f.eks. Vesker" aria-label="New category, Norwegian name" maxLength={40} className={field} />
          </div>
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
            Rename or reorder
          </a>
        </span>
      )}
    </div>
  );
}
