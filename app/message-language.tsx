"use client";

import { useSyncExternalStore } from "react";
import { LANGUAGE_NAME, LOCALES, isLocale, type Locale } from "@/lib/i18n";
import { useT } from "./i18n-provider";

// The language of WhatsApp messages to customers. It is separate from the screen language:
// an owner reading Chinese may still write to a Malay customer in BM. Remembered on this
// phone only; a per-customer choice would need a database column, and the schema stays as it is.
const KEY = "bs-msg-lang";
const listeners = new Set<() => void>();
const subscribe = (onChange: () => void) => {
  listeners.add(onChange);
  return () => { listeners.delete(onChange); };
};

export function useMessageLang(): { value: Locale; set: (lang: Locale) => void } {
  const { locale } = useT();
  const saved = useSyncExternalStore(subscribe, () => localStorage.getItem(KEY), () => null);
  return {
    value: isLocale(saved) ? saved : locale,
    set(lang) {
      try { localStorage.setItem(KEY, lang); } catch { /* private mode: the choice lasts until reload */ }
      listeners.forEach((notify) => notify());
    },
  };
}

// Sits next to a send button: "Bahasa mesej [BM ▾]".
export function MessageLanguage({ value, set }: { value: Locale; set: (lang: Locale) => void }) {
  const { t } = useT();
  return (
    <label className="msg-lang">
      {t.common.messageLanguage}
      <select className="lang-switch" value={value} onChange={(e) => set(e.target.value as Locale)}>
        {LOCALES.map((l) => <option key={l} value={l}>{LANGUAGE_NAME[l]}</option>)}
      </select>
    </label>
  );
}
