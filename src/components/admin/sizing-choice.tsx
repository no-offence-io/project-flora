"use client";

import { useEffect, useRef, useState } from "react";

export type SizingValue = "sizes" | "both" | "measurements" | "none";

/*
 * How a piece is sized, as two boxes to tick: standard sizes, tailored, both, or neither (one
 * size). The linen pants are sold both ways, so both are ticked; nothing has to be read to find the
 * one line of a list that means "both".
 *
 * The form is sent the same single `sizing` value it always was, so the rest of the editor (which
 * shows the sizes list, the stock number and the tailoring extra depending on it) and the save
 * action are unchanged.
 */
export default function SizingChoice({ initial }: { initial: SizingValue }) {
  const [sizes, setSizes] = useState(initial === "sizes" || initial === "both");
  const [tailored, setTailored] = useState(initial === "measurements" || initial === "both");
  const value: SizingValue = sizes ? (tailored ? "both" : "sizes") : tailored ? "measurements" : "none";
  const field = useRef<HTMLInputElement>(null);
  const first = useRef(true);
  // The parts of the editor that depend on the choice listen for a change on the form; a hidden
  // field never announces one by itself, so it is announced here once the new value is in place.
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    field.current?.dispatchEvent(new Event("change", { bubbles: true }));
  }, [value]);

  const row = "flex min-h-[44px] cursor-pointer items-start gap-[12px] border border-black/20 p-[12px] transition-colors has-[:checked]:border-black";
  const box = "mt-[1px] h-[18px] w-[18px] shrink-0 accent-black";
  return (
    <fieldset className="m-0 flex min-w-0 flex-col gap-[8px] border-0 p-0 font-gotham text-paragraph text-black">
      <legend className="mb-[6px] p-0 text-[11px] leading-normal text-black">How is it sold? Tick all that apply.</legend>
      <input ref={field} type="hidden" name="sizing" value={value} />
      <label className={row}>
        <input type="checkbox" checked={sizes} onChange={(e) => setSizes(e.target.checked)} className={box} />
        <span className="flex min-w-0 flex-col">
          Standard sizes
          <span className="text-[11px] leading-normal text-black/50">S, M, L or 36, 38… Each size has its own stock.</span>
        </span>
      </label>
      <label className={row}>
        <input type="checkbox" checked={tailored} onChange={(e) => setTailored(e.target.checked)} className={box} />
        <span className="flex min-w-0 flex-col">
          Tailored
          <span className="text-[11px] leading-normal text-black/50">Made to the customer&apos;s measurements. Made to order, so it never runs out.</span>
        </span>
      </label>
      <span className="text-[11px] leading-normal text-black/50" role="status">
        {value === "both" ? "The customer picks a size, or Tailored and gives their measurements." : value === "sizes" ? "The customer picks a size from the list below." : value === "measurements" ? "Every piece is made to the customer's measurements in cm (what to ask for is set under Settings → Sizing)." : "Neither ticked: one size, like an accessory or a vintage piece."}
      </span>
    </fieldset>
  );
}
