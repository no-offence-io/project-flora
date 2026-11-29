"use client";

import { useState } from "react";
import { cleanTags, MAX_TAGS } from "@/lib/categories";

/*
 * A product's search words: type one, press Add (or Enter, or a comma) and it becomes a chip; the ×
 * on a chip takes it off. They are never shown in the shop; the shop's search looks through them, so
 * a customer who types "purse" finds a piece whose name doesn't say so.
 *
 * It posts `tags` once per word. The box itself belongs to no form, so Enter adds a word and never
 * saves the product by accident. Pasting "bag, purse, leather" adds all three.
 */
export default function TagInput({ values }: { values: string[] }) {
  const [tags, setTags] = useState<string[]>(() => cleanTags(values));
  const [text, setText] = useState("");
  const add = (raw: string) => {
    setTags((all) => cleanTags([...all, raw]));
    setText("");
  };
  const full = tags.length >= MAX_TAGS;
  return (
    <div className="flex min-w-0 flex-col gap-[8px] font-gotham text-paragraph text-black">
      <span className="text-[11px] leading-normal text-black">Search words</span>
      {tags.map((tag) => (
        <input key={tag} type="hidden" name="tags" value={tag} />
      ))}
      <div className="flex gap-[8px]">
        <input
          value={text}
          onChange={(e) => (/[,;\n]/.test(e.target.value) ? add(e.target.value) : setText(e.target.value))}
          onKeyDown={(e) => {
            if (e.key !== "Enter") return;
            e.preventDefault();
            if (text.trim()) add(text);
          }}
          onBlur={() => text.trim() && add(text)}
          disabled={full}
          maxLength={200}
          placeholder={full ? "That is plenty" : "e.g. bag, purse, veske"}
          aria-label="Add a search word"
          enterKeyHint="done"
          autoCapitalize="none"
          className="min-w-0 flex-1 border border-black/20 bg-transparent p-[12px] font-gotham text-paragraph text-black outline-none placeholder:text-black/50 focus:border-black/60 disabled:opacity-50"
        />
        <button type="button" onClick={() => text.trim() && add(text)} disabled={full || !text.trim()} className="shrink-0 border border-black px-[18px] text-black transition-colors hover:bg-black hover:text-white disabled:opacity-40 disabled:hover:bg-transparent disabled:hover:text-black">
          Add
        </button>
      </div>
      {tags.length > 0 && (
        <ul className="m-0 flex list-none flex-wrap gap-[6px] p-0">
          {tags.map((tag) => (
            <li key={tag} className="flex items-center gap-[2px] border border-black/20 py-[2px] pr-[2px] pl-[10px] text-[11px] leading-normal">
              {tag}
              <button type="button" onClick={() => setTags((all) => all.filter((t) => t !== tag))} aria-label={`Remove ${tag}`} className="flex h-[26px] w-[26px] items-center justify-center text-[15px] leading-none text-black/50 hover:text-black">
                ×
              </button>
            </li>
          ))}
        </ul>
      )}
      <span className="text-[11px] leading-normal text-black/50">Words a customer might type that are not in the name, in either language. Never shown in the shop, only searched.</span>
    </div>
  );
}
