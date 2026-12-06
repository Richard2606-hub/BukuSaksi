"use client";

import { useEffect, useState } from "react";
import { loadShopInfo } from "./current-shop";

// Keeps an unsaved form in sessionStorage, so leaving the page and coming back doesn't lose
// the work (audit N15). `value` null means nothing worth keeping, and the stored draft goes.
// Pass a memoised value: it is saved each time it changes.
// Drafts are kept per shop, so switching shops never carries a half-typed debt or bill
// into the other shop; coming back to the first shop brings its draft back.
export function useSessionDraft<T>(key: string, value: T | null, restore: (saved: T) => void) {
  const [storageKey, setStorageKey] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    loadShopInfo().then((info) => {
      if (!alive) return;
      const k = info?.current_id ? `${key}:${info.current_id}` : key;
      try {
        const raw = sessionStorage.getItem(k);
        if (raw) restore(JSON.parse(raw) as T);
      } catch { /* unreadable draft: start fresh */ }
      setStorageKey(k);
    });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per visit
  }, [key]);

  useEffect(() => {
    if (!storageKey) return; // renders before the restore would overwrite the saved draft
    try {
      if (value == null) sessionStorage.removeItem(storageKey);
      else sessionStorage.setItem(storageKey, JSON.stringify(value));
    } catch {
      // shortcut: storage full (several big photos) drops the whole draft rather than keep an older one.
      try { sessionStorage.removeItem(storageKey); } catch { /* private mode */ }
    }
  }, [storageKey, value]);
}
