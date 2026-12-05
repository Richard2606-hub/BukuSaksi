"use client";

import { LANGUAGE_NAME, LOCALES, LOCALE_COOKIE, isLocale } from "@/lib/i18n";
import { useT } from "./i18n-provider";

// BM · English · 中文. The label is in all three so anyone can find it.
export default function LanguageSwitcher() {
  const { locale } = useT();

  function change(next: string) {
    if (!isLocale(next) || next === locale) return;
    document.cookie = `${LOCALE_COOKIE}=${next}; path=/; max-age=31536000; samesite=lax`;
    // A full reload drops pages the router already holds in the old language.
    location.reload();
  }

  return (
    <select aria-label="Bahasa · Language · 语言" value={locale} onChange={(e) => change(e.target.value)} className="lang-switch">
      {LOCALES.map((l) => (
        <option key={l} value={l}>{LANGUAGE_NAME[l]}</option>
      ))}
    </select>
  );
}
