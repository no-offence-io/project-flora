"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";

/*
 * The search bar at the top of the dashboard's sidebar. Typing shows the results on the right
 * (admin/(app)/search) a moment after the last key; Enter shows them at once. The first search
 * from another page is a new step in the history, so Back returns to that page; the rest only
 * replace it. "/" or ⌘K / Ctrl+K puts the cursor here from anywhere in the dashboard.
 */
const SEARCH = "/admin/search";

export default function AdminSearch({ onSearch, shortcut = false }: { /** Called on Enter, e.g. to close the phone menu so the results show. */ onSearch?: () => void; /** Only one bar on the page listens for the keys. */ shortcut?: boolean }) {
  const router = useRouter();
  const path = usePathname();
  const params = useSearchParams();
  const inUrl = path === SEARCH ? (params.get("q") ?? "") : "";
  const [value, setValue] = useState(inUrl);
  // What this bar itself last asked for, so its own navigation never overwrites what is being typed.
  const [sent, setSent] = useState(inUrl);
  const input = useRef<HTMLInputElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // The address changed some other way (Back, a link, leaving the results): show what it holds,
  // which is nothing on any other page.
  const [seen, setSeen] = useState(inUrl);
  if (inUrl !== seen) {
    setSeen(inUrl);
    if (inUrl !== sent) {
      setValue(inUrl);
      setSent(inUrl);
    }
  }

  const show = (q: string, now = false) => {
    if (timer.current) clearTimeout(timer.current);
    const go = () => {
      setSent(q.trim());
      const href = q.trim() ? `${SEARCH}?q=${encodeURIComponent(q.trim())}` : SEARCH;
      if (window.location.pathname === SEARCH) router.replace(href, { scroll: false });
      else if (q.trim()) router.push(href);
    };
    if (now) go();
    else timer.current = setTimeout(go, 250);
  };

  useEffect(() => () => void (timer.current && clearTimeout(timer.current)), []);

  useEffect(() => {
    if (!shortcut) return;
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const typing = target && (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName));
      if ((e.key === "k" && (e.metaKey || e.ctrlKey)) || (e.key === "/" && !typing)) {
        e.preventDefault();
        input.current?.focus();
        input.current?.select();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [shortcut]);

  return (
    <form
      role="search"
      onSubmit={(e) => {
        e.preventDefault();
        show(value, true);
        input.current?.blur();
        onSearch?.();
      }}
    >
      <input
        ref={input}
        type="search"
        name="q"
        value={value}
        onChange={(e) => {
          setValue(e.target.value);
          show(e.target.value);
        }}
        onKeyDown={(e) => {
          if (e.key === "Escape" && value) {
            e.stopPropagation();
            setValue("");
            show("", true);
          }
        }}
        placeholder="Search"
        aria-label="Search the dashboard"
        autoComplete="off"
        spellCheck={false}
        enterKeyHint="search"
        className="w-full min-w-0 border border-black/20 bg-transparent px-[10px] py-[8px] font-gotham text-paragraph text-black outline-none placeholder:text-black/50 focus:border-black/60"
      />
    </form>
  );
}
