"use client";

import { createContext, useContext, type ReactNode } from "react";
import type { Locale } from "@/lib/i18n";
import type { Dict } from "@/lib/dictionaries/ms";

const I18nContext = createContext<{ t: Dict; locale: Locale } | null>(null);

// Set once in app/[lang]/layout.tsx with only the current language's words.
export function I18nProvider({ t, locale, children }: { t: Dict; locale: Locale; children: ReactNode }) {
  return <I18nContext value={{ t, locale }}>{children}</I18nContext>;
}

export function useT(): { t: Dict; locale: Locale } {
  const value = useContext(I18nContext);
  if (!value) throw new Error("useT() needs <I18nProvider> from app/[lang]/layout.tsx");
  return value;
}

// "Sent to **a@b.com**." -> Sent to <b>a@b.com</b>. Lets each language put the bold part where it fits.
export function bold(text: string): ReactNode[] {
  return text.split("**").map((part, i) => (i % 2 ? <b key={i}>{part}</b> : part));
}
