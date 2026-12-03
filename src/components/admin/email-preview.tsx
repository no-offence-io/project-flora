"use client";

import { useEffect, useRef, useState } from "react";

/*
 * The email as the customer gets it, next to the boxes it is written in (Automatic emails). It is
 * made on the server by the same code that sends the real one, and asked for again a moment after
 * the last key. If asking fails, the last picture stays: the preview never gets in the way of
 * writing or saving.
 */
type Made = { subject: string; html: string };
type Both = { en: Made; no: Made };

export default function EmailPreview({ formId, first, render }: { /** The form whose boxes it shows. */ formId: string; first: Both; render: (data: FormData) => Promise<Both | null> }) {
  const [both, setBoth] = useState(first);
  const [lang, setLang] = useState<"en" | "no">("en");
  const [behind, setBehind] = useState(false);
  const asked = useRef(0);

  useEffect(() => {
    const form = document.getElementById(formId);
    if (!(form instanceof HTMLFormElement)) return;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const draw = async () => {
      const mine = ++asked.current;
      try {
        const next = await render(new FormData(form));
        if (next && mine === asked.current) setBoth(next);
      } catch (err) {
        console.warn("[preview] kept the last one:", err);
      } finally {
        if (mine === asked.current) setBehind(false);
      }
    };
    const onInput = (e: Event) => {
      // Whichever column is being written in is the one to look at.
      const name = (e.target as HTMLInputElement | null)?.name ?? "";
      if (name.endsWith(".no")) setLang("no");
      else if (name.endsWith(".en")) setLang("en");
      setBehind(true);
      if (timer) clearTimeout(timer);
      timer = setTimeout(draw, 500);
    };
    form.addEventListener("input", onInput);
    return () => {
      form.removeEventListener("input", onInput);
      if (timer) clearTimeout(timer);
    };
  }, [formId, render]);

  const mail = both[lang];
  // Links and buttons in the picture lead nowhere.
  const html = mail.html.replace("</head>", "<style>a{pointer-events:none}</style></head>");
  const tab = (l: "en" | "no", label: string) => (
    <button type="button" onClick={() => setLang(l)} aria-pressed={lang === l} className={`border px-[12px] py-[6px] font-gotham text-[11px] transition-colors ${lang === l ? "border-black bg-black text-white" : "border-black/20 text-black hover:border-black/60"}`}>
      {label}
    </button>
  );

  return (
    <section aria-label="Preview" className="flex min-w-0 flex-col gap-[12px] xl:sticky xl:top-[24px] xl:w-[600px] xl:shrink-0">
      <div className="flex items-center gap-[8px]">
        <span className="flex-1 font-gotham text-paragraph text-black">As the customer gets it</span>
        {tab("en", "English")}
        {tab("no", "Norsk")}
      </div>
      <div className="flex min-w-0 flex-col border-[0.5px] border-black/25 bg-white">
        <p className="m-0 flex min-w-0 gap-[8px] border-b-[0.5px] border-black/25 px-[12px] py-[10px] font-gotham text-[11px] leading-normal text-black">
          <span className="shrink-0 text-black/50">Subject</span>
          <span data-preview-subject className="min-w-0 break-words">{mail.subject}</span>
        </p>
        <iframe title={`Preview, ${lang === "no" ? "Norsk" : "English"}`} sandbox="" srcDoc={html} className={`h-[720px] w-full border-0 bg-white transition-opacity ${behind ? "opacity-60" : ""}`} />
      </div>
      <p className="m-0 font-gotham text-[11px] leading-normal text-black/50">With a made-up customer and order. It follows what you write; nothing is kept until you save.</p>
    </section>
  );
}
