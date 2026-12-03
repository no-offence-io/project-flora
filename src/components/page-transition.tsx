"use client";

import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { endGlide } from "@/lib/glide";
import { DEFAULT_TRANSITION, type TransitionSetting } from "@/lib/page-transition-shared";

const OUT_MS = 280;
/** Fired when the veil fully covers the screen, just before the next page is requested. */
export const PAGE_COVERED = "flora:page-covered";

/** True when `href` leads to another page (so the fade will run and the menu can wait for it). */
export function leadsElsewhere(href: string): boolean {
  if (typeof window === "undefined") return false;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return false;
  const url = new URL(href, window.location.href);
  return url.origin === window.location.origin && url.pathname !== window.location.pathname;
}
const IN_MS = 450;
/** Ready before anyone clicks, so the menu's pages open at once. */
const MAIN_PAGES = ["/shop", "/vintage", "/values", "/about"];
/** Pages that show the customer's own data, which must never be served from before a sign-in. */
const NEVER_AHEAD = /^\/(account|checkout|order|api|admin)/;

/**
 * Fades the whole shop between pages — navbar, menu and footer included — in every browser.
 *
 * A veil in the page's own background colour covers the screen. A click on an internal link is
 * caught first (capture phase): the veil fades in, the navigation starts once it is opaque, and
 * when the new page has rendered the veil fades out again. While a slow page loads the veil just
 * stays up, so nothing half-loaded is ever seen. Back/forward can't be caught before they happen,
 * so those snap the veil up and fade it away on the new page. Next's <Link> skips its own
 * navigation when the click was already handled, but still runs its onClick (the menu closes).
 *
 * The shop's other transitions (push, blink, blur) need the old and the new page on screen at the
 * same moment, which a veil can't do, so they use the browser's View Transitions: it snapshots the
 * old page, we navigate, and globals.css animates the snapshot against the new page. The data-pt
 * attributes on <html> pick the animation. A browser without it gets the fade. Back/forward can't
 * be caught for these either, so those keep the veil. The dashboard always fades.
 */
export default function PageTransition({ area = "shop", setting = DEFAULT_TRANSITION, logoSrc }: { area?: "shop" | "admin"; setting?: TransitionSetting; logoSrc?: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const [phase, setPhase] = useState<"idle" | "out" | "covered" | "in">("idle");
  const pending = useRef<string | null>(null);
  const failSafe = useRef<number>(0);
  const pageReady = useRef<(() => void) | null>(null);
  const animating = useRef(false);
  // The page on screen, and whether the one arriving was reached with Back or Forward.
  const shown = useRef(pathname);
  const wentBack = useRef(false);
  const { type, direction, middle, axis } = setting;

  // A page opened by a link starts at its top, wherever the page before it was scrolled to and
  // whether or not it was still moving. Next scrolls to the top itself, but a glide under way
  // (smooth-scroll.tsx) then carried on from there and left the new page part-way down. Done here
  // every time, before the page is painted. Back and Forward are left alone (the browser returns
  // to where one was), and so is a link to a place on a page (#…), which Next scrolls to.
  useLayoutEffect(() => {
    if (shown.current === pathname) return;
    shown.current = pathname;
    const back = wentBack.current;
    wentBack.current = false;
    const toTop = !back && !window.location.hash;
    // The shop scrolls with a glide: one still under way when the link was pressed is ended, or it
    // would carry on down the new page.
    endGlide(toTop);
    if (toTop) window.scrollTo({ top: 0, left: 0, behavior: "instant" });
  }, [pathname]);

  useEffect(() => {
    /** Push, blink or blur: snapshot, navigate, animate. False if this browser can't. */
    const viewTransition = (href: string) => {
      if (type === "fade" || !document.startViewTransition) return false;
      const root = document.documentElement;
      root.dataset.pt = type === "push" && middle ? "push-middle" : type;
      root.dataset.ptDir = direction;
      root.dataset.ptAxis = axis;
      animating.current = true;
      const vt = document.startViewTransition(
        () =>
          new Promise<void>((resolve) => {
            // The old page is captured by now, so what changes from here is only seen in the new one.
            window.dispatchEvent(new Event(PAGE_COVERED));
            if (root.dataset.pt === "push-middle") root.dataset.ptShow = "middle";
            pageReady.current = resolve;
            router.push(href);
            // The browser gives up after 4 seconds; a slow page then simply appears when it is ready.
            window.setTimeout(resolve, 3500);
          }),
      );
      vt.finished.finally(() => {
        for (const key of ["pt", "ptDir", "ptAxis", "ptShow"]) delete root.dataset[key];
        animating.current = false;
      });
      return true;
    };
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.("a");
      if (!a || a.target === "_blank" || a.hasAttribute("download")) return;
      const url = new URL(a.href, window.location.href);
      if (url.origin !== window.location.origin) return;
      if (url.pathname.startsWith("/api")) return;
      // Each area fades within itself; crossing between shop and admin is an ordinary page load.
      const inAdmin = url.pathname.startsWith("/admin");
      if ((area === "admin") !== inAdmin) return;
      if (url.pathname.endsWith("/export")) return; // file downloads
      // Same page (only the hash or the query changes): let it happen normally.
      if (url.pathname === window.location.pathname) return;
      if (reduced) return;
      // "None": an ordinary navigation, but a menu still open has to close.
      if (area === "shop" && type === "none") {
        window.dispatchEvent(new Event(PAGE_COVERED));
        return;
      }
      e.preventDefault();
      if (animating.current) return;
      const href = url.pathname + url.search + url.hash;
      if (area === "shop" && viewTransition(href)) return;
      pending.current = href;
      setPhase("out");
      window.setTimeout(() => {
        setPhase("covered");
        // Menus that stayed open during the fade close now, out of sight under the veil.
        window.dispatchEvent(new Event(PAGE_COVERED));
        router.push(href);
      }, OUT_MS);
      window.clearTimeout(failSafe.current);
      failSafe.current = window.setTimeout(() => setPhase("idle"), 6000);
    };
    const onPop = () => {
      // The address has already changed by now: only a move to another page counts.
      if (window.location.pathname !== shown.current) wentBack.current = true;
      if (!reduced && !(area === "shop" && type === "none")) setPhase("covered");
    };
    document.addEventListener("click", onClick, true);
    window.addEventListener("popstate", onPop);
    return () => {
      document.removeEventListener("click", onClick, true);
      window.removeEventListener("popstate", onPop);
    };
  }, [router, area, type, direction, middle, axis]);

  // Fetch a page's content ahead of the click: the main pages and every link on screen, then any
  // link hovered or touched. Only the page itself, as photos load when they are reached. A click
  // then has nothing to wait for, so the transition starts at once.
  useEffect(() => {
    if (area !== "shop") return;
    const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
    if (connection?.saveData) return;
    const fetched = new Set<string>();
    const fetchAhead = (href: string) => {
      const url = new URL(href, window.location.href);
      if (url.origin !== window.location.origin || NEVER_AHEAD.test(url.pathname) || fetched.has(url.pathname)) return;
      fetched.add(url.pathname);
      // "full": the whole page. By default Next fetches only part of a page personalised by cookies,
      // and the click then waits for the server anyway.
      router.prefetch(url.pathname + url.search, { kind: "full" } as never);
    };
    // Whatever links are on screen, phones included, where there is no hover to give a head start.
    const fetchVisible = () => {
      for (const a of document.querySelectorAll<HTMLAnchorElement>(".shop-content a[href^='/']")) {
        const box = a.getBoundingClientRect();
        if (box.width && box.bottom > 0 && box.top < window.innerHeight) fetchAhead(a.href);
      }
    };
    let settle = 0;
    const onScroll = () => {
      window.clearTimeout(settle);
      settle = window.setTimeout(fetchVisible, 250);
    };
    const onPoint = (e: Event) => {
      const a = (e.target as Element | null)?.closest?.("a");
      if (a?.href) fetchAhead(a.href);
    };
    const idle = window.setTimeout(() => {
      MAIN_PAGES.forEach(fetchAhead);
      fetchVisible();
    }, 600);
    document.addEventListener("pointerover", onPoint, { passive: true });
    document.addEventListener("touchstart", onPoint, { passive: true });
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.clearTimeout(idle);
      window.clearTimeout(settle);
      window.removeEventListener("scroll", onScroll);
      document.removeEventListener("pointerover", onPoint);
      document.removeEventListener("touchstart", onPoint);
    };
  }, [router, area, pathname]);

  // The new page has rendered: give it a frame, then reveal it.
  useEffect(() => {
    pending.current = null;
    pageReady.current?.();
    pageReady.current = null;
    const frame = requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        setPhase((p) => (p === "covered" || p === "out" ? "in" : p));
      }),
    );
    const done = window.setTimeout(() => setPhase((p) => (p === "in" ? "idle" : p)), IN_MS + 50);
    return () => {
      cancelAnimationFrame(frame);
      window.clearTimeout(done);
    };
  }, [pathname]);

  const visible = phase === "out" || phase === "covered";
  return (
    <>
      <div
        aria-hidden
        className={`page-veil pointer-events-none fixed inset-0 z-[90] bg-white ${area === "admin" ? "admin-veil" : ""}`}
        style={{
          opacity: visible ? 1 : 0,
          transition: `opacity ${phase === "out" ? OUT_MS : phase === "covered" ? 0 : IN_MS}ms ${phase === "out" ? "ease-in" : "ease-out"}`,
          pointerEvents: visible ? "auto" : "none",
        }}
      />
      {/* While the next page is fetched: a line across the top. */}
      <div aria-hidden className={`page-progress ${visible ? "is-on" : ""}`} />
      {/* The middle screen. Hidden, but its logo is loaded, until a push passes through it. */}
      {area === "shop" && type === "push" && middle && logoSrc && (
        <div aria-hidden className="page-middle fixed inset-0 z-[95] items-center justify-center bg-black">
          <Image src={logoSrc} alt="" width={486.544} height={109.193} loading="eager" className="h-auto w-[172px] md:w-[280px]" style={{ height: "auto" }} />
        </div>
      )}
    </>
  );
}
