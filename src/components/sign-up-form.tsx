"use client";

import { useActionState, type ReactNode } from "react";
import { Busy } from "./busy";
import RolloverText from "./rollover-text";
import { useT } from "@/components/i18n-provider";
import { subscribe, type SignUpState } from "@/lib/newsletter-actions";

/**
 * What changes in the sign-up banner: its words and its form, in the Figma desktop pill or the
 * stacked mobile form. `intro` is the banner's own title and text, drawn on the server. The form
 * posts to the `subscribe` server action; once that succeeds, the title, the text and the form all
 * give way to the words for somebody who has signed up, so the whole banner says it went through.
 */
export default function SignUpForm({ layout, buttonLabel, intro, doneTitle, doneText }: { layout: "desktop" | "mobile"; buttonLabel?: string; intro: ReactNode; /** Shown in place of the title and the text after a sign-up. */ doneTitle: string; doneText: string }) {
  const [state, action, pending] = useActionState<SignUpState, FormData>(subscribe, { status: "idle" });
  const t = useT();
  const id = `signup-email-${layout}`;

  if (state.status === "ok") {
    // `relative`: the banner's photo is positioned, and anything that is not would be drawn under it.
    return (
      <div role="status" className={`signup-done relative flex w-full flex-col items-center text-center ${layout === "desktop" ? "max-w-[1000px] gap-[45px] px-[24px]" : "gap-[24px]"}`}>
        <h2 className={`m-0 font-americana text-balance uppercase ${layout === "desktop" ? "text-banner-title" : "text-big-header-mobile"}`}>{doneTitle}</h2>
        <p className={`m-0 w-full font-gotham text-paragraph whitespace-pre-line ${layout === "desktop" ? "max-w-[537px]" : ""}`}>{doneText}</p>
      </div>
    );
  }
  const message = state.status === "invalid" ? t("signup.invalid") : state.status === "failed" ? t("signup.failed") : null;
  const label = buttonLabel ?? t("signup.button");

  if (layout === "desktop") {
    return (
      <>
      {intro}
      <form action={action} className="flex w-[512px] flex-col gap-[8px]">
        <label htmlFor={id} className="sr-only">
          {t("signup.email")}
        </label>
        <input type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden className="hidden" />
        <div className="flex items-center justify-between rounded-full border border-white py-[6px] pr-[6px] pl-[12px]">
          <input
            id={id}
            name="email"
            type="email"
            required
            placeholder={t("signup.placeholder")}
            autoComplete="email"
            className="min-w-0 flex-1 bg-transparent font-gotham text-paragraph text-white outline-none placeholder:text-white"
          />
          <button type="submit" disabled={pending} className="shrink-0 rounded-full bg-black px-[12px] py-[6px] font-gotham text-paragraph whitespace-nowrap ">
            <Busy state={pending ? "pending" : "idle"}><RolloverText text={label} /></Busy>
          </button>
        </div>
        {message && (
          <p className="m-0 text-center font-gotham text-[11px] leading-normal" role="alert">
            {message}
          </p>
        )}
      </form>
      </>
    );
  }
  return (
    <>
    {intro}
    <form action={action} className="relative flex w-full flex-col gap-[8px]">
      <label htmlFor={id} className="sr-only">
        {t("signup.email")}
      </label>
      <input type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden className="hidden" />
      <input
        id={id}
        name="email"
        type="email"
        required
        placeholder={t("signup.placeholder")}
        autoComplete="email"
        className="h-[39px] w-full rounded-full border border-white bg-white pl-[12px] pr-[6px] font-gotham text-paragraph text-black outline-none placeholder:text-[#939393]"
      />
      <button type="submit" disabled={pending} className="flex h-[39px] w-full items-center justify-center rounded-full bg-black px-[12px] font-gotham text-paragraph text-white ">
        <Busy state={pending ? "pending" : "idle"}><RolloverText text={label} /></Busy>
      </button>
      {message && (
        <p className="m-0 text-center font-gotham text-[11px] leading-normal" role="alert">
          {message}
        </p>
      )}
    </form>
    </>
  );
}
