"use client";

import SafeForm from "@/components/admin/safe-form";
import { FormBusy } from "@/components/busy";
import { deleteProduct, duplicateProduct } from "@/app/admin/(app)/actions";

/*
 * Copy and Delete on a row of the products list, so neither needs the product opened first, as in
 * the owner's old shop. Copy opens the new copy (hidden from the shop) for editing; Delete asks
 * first, then the list comes back as it was, filters and all.
 */
export default function ProductRowActions({ id, name, back }: { id: string; name: string; /** The list's own address, to come back to. */ back: string }) {
  const button = "flex h-[32px] items-center px-[10px] text-[11px] leading-normal transition-colors";
  return (
    <SafeForm action={duplicateProduct} also={{ delete: deleteProduct }} className="flex shrink-0 items-center gap-[4px]">
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="back" value={back} />
      <button type="submit" aria-label={`Duplicate ${name}`} title="Make a copy to start a new product from" className={`${button} border border-black/20 text-black hover:border-black`}>
        <FormBusy>Duplicate</FormBusy>
      </button>
      <button type="submit" name="_do" value="delete" aria-label={`Delete ${name}`} data-confirm={`Delete ${name}? It disappears from the shop at once and cannot be brought back. Orders it was in keep it.`} className={`${button} text-black/50 underline hover:text-[#b00020]`}>
        Delete
      </button>
    </SafeForm>
  );
}
