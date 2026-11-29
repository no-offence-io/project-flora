"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { uploadFile } from "@/lib/admin/upload-client";

type Item = { id: string; name: string; fraction: number; state: "going" | "done" | "failed"; why?: string };

/*
 * The media bank's "add files": choose as many photos and videos as you like and each goes up on
 * its own, with its own bar. One that fails says why and the rest carry on; when they are all in,
 * the list below refreshes. Nothing here can take the page down: there is no form to be too big.
 */
export default function MediaUploader() {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [items, setItems] = useState<Item[]>([]);
  const busy = items.some((i) => i.state === "going");

  const add = async (files: File[]) => {
    const batch = files.map((file, n) => ({ file, id: `${Date.now()}-${n}` }));
    setItems((all) => [...all.filter((i) => i.state !== "done"), ...batch.map(({ file, id }) => ({ id, name: file.name, fraction: 0, state: "going" as const }))]);
    const set = (id: string, patch: Partial<Item>) => setItems((all) => all.map((i) => (i.id === id ? { ...i, ...patch } : i)));
    let landed = 0;
    for (const { file, id } of batch) {
      try {
        await uploadFile(file, (fraction) => set(id, { fraction }));
        set(id, { state: "done", fraction: 1 });
        landed++;
      } catch (err) {
        set(id, { state: "failed", why: err instanceof Error ? err.message : "The upload did not go through." });
      }
    }
    if (landed) router.refresh();
  };

  return (
    <div className="flex flex-col gap-[14px] font-gotham text-paragraph text-black">
      <input
        ref={input}
        type="file"
        accept="image/*,video/mp4,video/webm,video/quicktime"
        multiple
        className="hidden"
        tabIndex={-1}
        onChange={(e) => {
          const files = [...(e.target.files ?? [])];
          e.target.value = "";
          if (files.length) void add(files);
        }}
      />
      <button type="button" onClick={() => input.current?.click()} disabled={busy} className="flex items-center justify-center gap-[8px] border border-dashed border-black/40 py-[18px] text-black transition-colors hover:border-black disabled:opacity-50 md:max-w-[320px]">
        <span aria-hidden className="text-[18px] leading-none">+</span> {busy ? "Uploading…" : "Choose photos or videos"}
      </button>
      <span className="text-[11px] leading-normal text-black/50">Several at once is fine, and straight from the camera roll too: big photos are made lighter by themselves, and videos go up in pieces.</span>
      {items.length > 0 && (
        <ul className="m-0 flex list-none flex-col gap-[8px] p-0 text-[11px] leading-normal">
          {items.map((i) => (
            <li key={i.id} className="flex flex-wrap items-center gap-x-[10px] gap-y-[2px]" role={i.state === "failed" ? "alert" : "status"}>
              <span className="relative h-[2px] w-[80px] shrink-0 bg-black/15">
                <span className={`absolute inset-y-0 left-0 transition-[width] ${i.state === "failed" ? "bg-[#b00020]" : "bg-black"}`} style={{ width: `${Math.round(i.fraction * 100)}%` }} />
              </span>
              <span className="min-w-0 truncate">{i.name}</span>
              <span className={i.state === "failed" ? "text-[#b00020]" : "text-black/50"}>{i.state === "done" ? "added" : i.state === "failed" ? `not added. ${i.why}` : `${Math.round(i.fraction * 100)}%`}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
