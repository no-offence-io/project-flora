"use client";

import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from "react";
import { uploadFile } from "@/lib/admin/upload-client";

/*
 * The photos a product has, as the editor knows them while it is open: the saved ones, plus any
 * added since. A new photo is uploaded the moment it is chosen and is there to use at once, in the
 * Photos box and in every colour's picker, without saving in between. On Save the form posts each
 * new photo as a pair of fields (`newImageKey`, `newImageRef`); the save action adds them to the
 * product under those keys, which is what lets a colour point at a photo that was only just added.
 */
export type ProductPhoto = { key: string; ref: string; url: string };
type Coming = { id: string; name: string; fraction: number };

type Shared = {
  /** Saved photos and new ones together, in the order the shop will show them. */
  photos: ProductPhoto[];
  /** Only the new ones. */
  added: ProductPhoto[];
  coming: Coming[];
  errors: string[];
  /** Uploads the files one after the other; `each` is told about every photo as it lands (a saved or already-added one if it is the same file). */
  add: (files: File[], each?: (photo: ProductPhoto) => void) => Promise<void>;
  remove: (key: string) => void;
  dismiss: () => void;
};

const Photos = createContext<Shared | null>(null);
export const useProductPhotos = () => useContext(Photos);

let n = 0;
const newKey = () => `n${Date.now().toString(36)}${(n++).toString(36)}${Math.random().toString(36).slice(2, 6)}`;

export function ProductPhotos({ saved, children }: { saved: ProductPhoto[]; children: ReactNode }) {
  const [addedAll, setAdded] = useState<ProductPhoto[]>([]);
  const [coming, setComing] = useState<Coming[]>([]);
  const [errors, setErrors] = useState<string[]>([]);
  // After a save the new photos come back from the server as saved ones; they are no longer "new".
  const added = useMemo(() => addedAll.filter((a) => !saved.some((s) => s.key === a.key)), [addedAll, saved]);
  const photos = useMemo(() => [...saved, ...added], [saved, added]);
  const latest = useRef(photos);
  latest.current = photos;

  const add = useCallback(async (files: File[], each?: (photo: ProductPhoto) => void) => {
    for (const file of files) {
      const id = newKey();
      setComing((all) => [...all, { id, name: file.name, fraction: 0 }]);
      try {
        if (!file.type.startsWith("image/")) throw new Error("It is not a photo.");
        const stored = await uploadFile(file, (fraction) => setComing((all) => all.map((c) => (c.id === id ? { ...c, fraction } : c))));
        // The same file chosen twice is one photo, not two.
        const already = latest.current.find((p) => p.ref === stored.id);
        const photo = already ?? { key: newKey(), ref: stored.id, url: stored.url };
        if (!already) {
          latest.current = [...latest.current, photo];
          setAdded((all) => [...all, photo]);
        }
        each?.(photo);
      } catch (err) {
        setErrors((all) => [...all, `${file.name} was not added. ${err instanceof Error ? err.message : "The upload did not go through."}`]);
      } finally {
        setComing((all) => all.filter((c) => c.id !== id));
      }
    }
  }, []);
  const remove = useCallback((key: string) => setAdded((all) => all.filter((p) => p.key !== key)), []);
  const dismiss = useCallback(() => setErrors([]), []);

  const value = useMemo(() => ({ photos, added, coming, errors, add, remove, dismiss }), [photos, added, coming, errors, add, remove, dismiss]);
  return <Photos.Provider value={value}>{children}</Photos.Provider>;
}

/** What is on its way and what went wrong, said the same way wherever photos can be added. */
export function UploadNotes() {
  const shared = useProductPhotos();
  if (!shared || (!shared.coming.length && !shared.errors.length)) return null;
  return (
    <div className="flex flex-col gap-[6px] font-gotham text-[11px] leading-normal">
      {shared.coming.map((c) => (
        <span key={c.id} role="status" className="flex items-center gap-[8px] text-black">
          <span className="relative h-[2px] w-[80px] shrink-0 bg-black/15">
            <span className="absolute inset-y-0 left-0 bg-black transition-[width]" style={{ width: `${Math.round(c.fraction * 100)}%` }} />
          </span>
          <span className="truncate">
            Uploading {c.name}… {Math.round(c.fraction * 100)}%
          </span>
        </span>
      ))}
      {shared.errors.map((e, i) => (
        <span key={i} role="alert" className="text-[#b00020]">
          {e}
        </span>
      ))}
      {shared.errors.length > 0 && (
        <button type="button" onClick={shared.dismiss} className="self-start text-black/50 underline hover:text-black">
          OK
        </button>
      )}
    </div>
  );
}

/** The Photos box's own part: the photos added since the last save, and the button that adds more. */
export function NewPhotos() {
  const shared = useProductPhotos();
  const input = useRef<HTMLInputElement>(null);
  if (!shared) return null;
  return (
    <div className="flex flex-col gap-[12px] font-gotham text-paragraph text-black">
      {shared.added.map((p) => (
        <span key={p.key}>
          <input type="hidden" name="newImageKey" value={p.key} />
          <input type="hidden" name="newImageRef" value={p.ref} />
        </span>
      ))}
      {shared.added.length > 0 && (
        <div className="flex flex-col gap-[8px]">
          <span className="text-[11px] leading-normal tracking-[0.2em] uppercase text-black/50">New, added when you save</span>
          <div className="grid grid-cols-4 gap-[8px] md:grid-cols-6">
            {shared.added.map((p) => (
              <div key={p.key} className="relative aspect-[4/5] overflow-hidden bg-[#f7f7f7] outline outline-1 outline-black/10">
                {/* eslint-disable-next-line @next/next/no-img-element -- a small Sanity thumbnail, sized by the CDN */}
                <img src={`${p.url}?w=200&q=70&auto=format`} alt="" className="absolute inset-0 h-full w-full object-contain p-[6px]" />
                <button type="button" onClick={() => shared.remove(p.key)} aria-label="Don't add this photo" title="Don't add this photo" className="absolute top-[4px] right-[4px] flex h-[20px] w-[20px] items-center justify-center bg-black text-[14px] leading-none text-white">
                  ×
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
      <UploadNotes />
      <input
        ref={input}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        tabIndex={-1}
        onChange={(e) => {
          const files = [...(e.target.files ?? [])];
          e.target.value = "";
          if (files.length) void shared.add(files);
        }}
      />
      <button type="button" onClick={() => input.current?.click()} className="flex items-center justify-center gap-[8px] border border-dashed border-black/40 py-[14px] text-black transition-colors hover:border-black">
        <span aria-hidden className="text-[18px] leading-none">+</span> Add photos
      </button>
      <span className="text-[11px] leading-normal text-black/50">Straight from the camera roll is fine: big photos are made lighter by themselves. A new photo can be given to a colour below at once.</span>
    </div>
  );
}

/**
 * The product's saved photos as a gallery of small tiles, in an order that can be changed. Each tile
 * is drawn by the server (a compact photo field, with the hidden field that says which photo it
 * is); this only decides the order they stand in, and since a form posts its fields in the order
 * they stand, that is the order the photos are saved in. The first is the shop's thumbnail.
 */
export function PhotoGrid({ items }: { items: { key: string; node: ReactNode }[] }) {
  const [order, setOrder] = useState<string[]>(() => items.map((i) => i.key));
  // Photos added or removed by a save: keep the chosen order for those still here, put new ones last.
  const keys = items.map((i) => i.key);
  const shown = [...order.filter((k) => keys.includes(k)), ...keys.filter((k) => !order.includes(k))];
  const byKey = new Map(items.map((i) => [i.key, i.node]));
  const move = (key: string, by: number) => {
    const at = shown.indexOf(key);
    const to = at + by;
    if (to < 0 || to >= shown.length) return;
    const next = [...shown];
    [next[at], next[to]] = [next[to], next[at]];
    setOrder(next);
  };
  const arrow = "flex h-[28px] flex-1 items-center justify-center border border-black/20 font-gotham text-[13px] leading-none text-black transition-colors hover:border-black disabled:opacity-25 disabled:hover:border-black/20";
  return (
    <div className="grid grid-cols-3 gap-x-[10px] gap-y-[16px] sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-4 xl:grid-cols-5">
      {shown.map((key, i) => (
        <div key={key} className="flex min-w-0 flex-col gap-[6px]">
          {byKey.get(key)}
          <span className="font-gotham text-[11px] leading-normal text-black/50">{i === 0 ? "Thumbnail" : `Photo ${i + 1}`}</span>
          {shown.length > 1 && (
            <span className="flex gap-[4px]">
              <button type="button" onClick={() => move(key, -1)} disabled={i === 0} aria-label={`Move photo ${i + 1} earlier`} className={arrow}>
                ←
              </button>
              <button type="button" onClick={() => move(key, 1)} disabled={i === shown.length - 1} aria-label={`Move photo ${i + 1} later`} className={arrow}>
                →
              </button>
            </span>
          )}
        </div>
      ))}
    </div>
  );
}
