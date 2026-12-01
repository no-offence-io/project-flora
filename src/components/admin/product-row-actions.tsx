"use client";

import SafeForm from "@/components/admin/safe-form";
import { FormBusy } from "@/components/busy";
import { deleteProduct, duplicateProduct, setProductVisible } from "@/app/admin/(app)/actions";

/*
 * Show or Hide, Copy and Delete on a row of the products list, so neither needs the product opened first, as in
 * the owner's old shop. Copy opens the new copy (hidden from the shop) for editing; Delete asks
 * first, then the list comes back as it was, filters and all.
 */
export default function ProductRowActions({ id, name, back, visible }: { id: string; name: string; /** The list's own address, to come back to. */ back: string; /** Shown in the shop now. */ visible: boolean }) {
  const button = "flex h-[32px] items-center px-[10px] text-[11px] leading-normal transition-colors";
  return (
    <SafeForm action={duplicateProduct} also={{ delete: deleteProduct, show: setProductVisible, hide: setProductVisible }} className="flex shrink-0 items-center gap-[4px]">
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="back" value={back} />
      <button type="submit" name="_do" value={visible ? "hide" : "show"} aria-label={`${visible ? "Hide" : "Show"} ${name} ${visible ? "from" : "in"} the shop`} title={visible ? "Take it out of the shop (nothing is deleted)" : "Put it in the shop"} className={`${button} border ${visible ? "border-black/20 text-black hover:border-black" : "border-black bg-black text-white hover:opacity-80"}`}>
        {visible ? "Hide" : "Show"}
      </button>
      <button type="submit" aria-label={`Duplicate ${name}`} title="Make a copy to start a new product from" className={`${button} border border-black/20 text-black hover:border-black`}>
        <FormBusy>Duplicate</FormBusy>
      </button>
      <button type="submit" name="_do" value="delete" aria-label={`Delete ${name}`} data-confirm={`Delete ${name}? It disappears from the shop at once and cannot be brought back. Orders it was in keep it.`} className={`${button} text-black/50 underline hover:text-[#b00020]`}>
        Delete
      </button>
    </SafeForm>
  );
}
