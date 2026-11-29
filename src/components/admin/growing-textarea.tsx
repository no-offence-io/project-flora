"use client";

import { useLayoutEffect, useRef } from "react";
import { FIELD } from "@/components/admin/ui";

/*
 * A box to write in that is as tall as what has been written: it opens with room for a proper
 * paragraph and grows a line at a time, so a long description is read and edited in one piece, not
 * through a slot five lines high. No scrollbar inside the box, no corner to drag.
 */
export default function GrowingTextarea({ rows = 8, className = "", ...props }: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const box = useRef<HTMLTextAreaElement>(null);
  const fit = () => {
    const el = box.current;
    // Hidden (a folded section): there is nothing to measure until it is shown, and it is fitted again on focus.
    if (!el || el.offsetParent === null) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight + 2}px`;
  };
  useLayoutEffect(fit, []);
  return <textarea ref={box} rows={rows} {...props} onInput={fit} onFocus={fit} className={`min-w-0 max-w-full ${FIELD} resize-none overflow-hidden ${className}`} />;
}
