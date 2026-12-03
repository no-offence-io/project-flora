"use client";

import { createContext, useContext, useEffect, useMemo, type ReactNode } from "react";
import { translator, type Translate } from "@/lib/i18n";
import type { Lang } from "@/lib/language-shared";

const I18nContext = createContext<Translate>(translator("en"));
const LangContext = createContext<Lang>("en");

/** Makes the current language's strings available to client components via useT(). */
export function I18nProvider({ lang, children }: { lang: Lang; children: ReactNode }) {
  // Memoised so `t` keeps its identity across renders: effects and callbacks list it as a
  // dependency, and a fresh function each render would re-run them (the checkout re-prices
  // the cart in one such effect).
  const t = useMemo(() => translator(lang), [lang]);
  // The page says which language it is in, for screen readers, hyphenation and the browser's own
  // translate offer. Set here, not on the server's <html>: the dashboard shares that element and is
  // always English.
  useEffect(() => {
    const before = document.documentElement.lang;
    document.documentElement.lang = lang === "no" ? "nb" : "en";
    return () => {
      document.documentElement.lang = before;
    };
  }, [lang]);
  return (
    <LangContext.Provider value={lang}>
      <I18nContext.Provider value={t}>{children}</I18nContext.Provider>
    </LangContext.Provider>
  );
}

/** The language itself, for what is not a dictionary text: country names, the payment form's own language. */
export function useLang(): Lang {
  return useContext(LangContext);
}

export function useT(): Translate {
  return useContext(I18nContext);
}
