"use client";

import { useEffect } from "react";
import Lenis from "lenis";
import "lenis/dist/lenis.css";
import { registerGlide } from "@/lib/glide";

/**
 * Smooth scrolling for the shop, with Lenis: the wheel and keyboard glide the page instead of
 * stepping it, the way most fashion and gallery sites move. Touch stays native (a finger already
 * scrolls smoothly, and fighting it feels wrong). It respects prefers-reduced-motion, lets nested
 * scroll areas such as the product photo rows scroll on their own, and pauses whenever the menu
 * locks the page (the menu sets `overflow: hidden` on the body; we watch for it), so a wheel over
 * the open menu doesn't move the page behind it. A change of page ends a glide that is under way
 * (see lib/glide.ts): left running, it went on into the new page and opened it part-way down.
 */
export default function SmoothScroll() {
  useEffect(() => {
    const lenis = new Lenis({
      duration: 1.25,
      easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
      smoothWheel: true,
      syncTouch: false,
      anchors: true,
      allowNestedScroll: true,
      autoRaf: true,
      respectReducedMotion: true,
    });
    const body = document.body;
    const sync = () => {
      if (body.style.overflow === "hidden") lenis.stop();
      else lenis.start();
    };
    const observer = new MutationObserver(sync);
    observer.observe(body, { attributes: true, attributeFilter: ["style"] });
    sync();
    // To the top for a page opened by a link. For Back, Forward and a link to a place on a page the
    // browser decides where the page goes, a moment later: the glide ends where the page is, and
    // again once the browser has moved it, so the next turn of the wheel starts from there.
    const here = () => lenis.scrollTo(lenis.actualScroll, { immediate: true, force: true });
    let later = 0;
    const unregister = registerGlide((toTop) => {
      window.clearTimeout(later);
      if (toTop) return lenis.scrollTo(0, { immediate: true, force: true });
      here();
      later = window.setTimeout(here, 300);
    });
    return () => {
      unregister();
      window.clearTimeout(later);
      observer.disconnect();
      lenis.destroy();
    };
  }, []);
  return null;
}
