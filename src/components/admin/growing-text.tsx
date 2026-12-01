"use client";

import { useLayoutEffect, useRef } from "react";
import { FIELD } from "@/components/admin/ui";

/*
 * A one-line text that grows downwards to show all of itself, instead of a box where a long text
 * scrolls out of sight ("local woodworkers in Vietnam, zero mass production…"). It is still one
 * line of text: Enter does nothing and a line break pasted in becomes a space, since the shop shows
 * these values on a line of their own. Sent with the form like any input, under `name`.
 */
export default function GrowingText({ name, defaultValue, placeholder, ariaLabel }: { name: string; defaultValue: string; placeholder?: string; ariaLabel?: string }) {
  const box = useRef<HTMLTextAreaElement>(null);
  const fit = () => {
    const el = box.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight + 2}px`;
  };
  // Fitted before it is first drawn, and again whenever the box changes width (a turned iPad).
  useLayoutEffect(() => {
    fit();
    const el = box.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    let width = el.clientWidth;
    let frame = 0;
    // Resized on the next frame, not inside the observer: changing its own height there makes
    // Safari report a "ResizeObserver loop" error.
    const watch = new ResizeObserver(() => {
      if (el.clientWidth === width) return;
      width = el.clientWidth;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(fit);
    });
    watch.observe(el);
    return () => {
      cancelAnimationFrame(frame);
      watch.disconnect();
    };
  }, []);
  return (
    <textarea
      ref={box}
      name={name}
      rows={1}
      defaultValue={defaultValue}
      placeholder={placeholder}
      aria-label={ariaLabel}
      onKeyDown={(e) => e.key === "Enter" && e.preventDefault()}
      onInput={(e) => {
        const el = e.currentTarget;
        if (/[\r\n]/.test(el.value)) {
          // The caret stays after what was typed or pasted, counted in the text as it now is.
          const at = el.value.slice(0, el.selectionStart).replace(/\s*[\r\n]+\s*/g, " ").length;
          el.value = el.value.replace(/\s*[\r\n]+\s*/g, " ");
          el.setSelectionRange(at, at);
        }
        fit();
      }}
      className={`min-w-0 max-w-full ${FIELD} block resize-none overflow-hidden leading-normal`}
    />
  );
}
