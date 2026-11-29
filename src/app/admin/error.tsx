"use client";

import { useEffect } from "react";

/*
 * The dashboard's last line of defence: what is shown if a page of it fails in a way nothing else
 * caught. Forms keep themselves on screen when a save fails (SafeForm) and uploads report their own
 * trouble, so this should be rare; when it does appear it says, in plain words, that the shop is
 * fine, and offers the way back, instead of the browser's bare "This page couldn't load".
 */
export default function AdminError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error("[admin]", error);
  }, [error]);
  const link = "flex items-center justify-center border border-black px-[18px] py-[12px] font-gotham text-paragraph text-black transition-colors hover:bg-black hover:text-white";
  return (
    <div className="flex min-h-[70vh] w-full items-center justify-center p-[24px]">
      <div className="flex max-w-[480px] flex-col gap-[18px] font-gotham text-paragraph leading-normal text-black">
        <h1 className="m-0 font-americana text-big-header-mobile">That didn&apos;t work</h1>
        <p className="m-0">
          Something went wrong showing this page. <strong className="font-normal underline underline-offset-4">The shop itself is fine</strong>, and nothing that was already saved has been lost.
        </p>
        <p className="m-0 text-black/50">Try again first. If it keeps happening, send Martin a screenshot of this page with what you were doing when it appeared.</p>
        <div className="flex flex-wrap gap-[12px]">
          <button type="button" onClick={reset} className="flex items-center justify-center bg-black px-[18px] py-[12px] font-gotham text-paragraph text-white transition-opacity hover:opacity-80">
            Try again
          </button>
          <button type="button" onClick={() => window.history.back()} className={link}>
            Go back
          </button>
          <a href="/admin" className={link}>
            To the dashboard
          </a>
        </div>
        <p className="m-0 text-[11px] text-black/50">
          {new Date().toLocaleString("nb-NO", { dateStyle: "short", timeStyle: "short" })}
          {error.digest ? ` · ref ${error.digest}` : ""}
        </p>
      </div>
    </div>
  );
}
