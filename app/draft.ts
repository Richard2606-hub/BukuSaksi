"use client";

import { useEffect, useState } from "react";

// Keeps an unsaved form in sessionStorage, so leaving the page and coming back doesn't lose
// the work (audit N15). `value` null means nothing worth keeping, and the stored draft goes.
// Pass a memoised value: it is saved each time it changes.
export function useSessionDraft<T>(key: string, value: T | null, restore: (saved: T) => void) {
  const [ready, setReady] = useState(false);

  useEffect(() => {
    try {
      const raw = sessionStorage.getItem(key);
      if (raw) restore(JSON.parse(raw) as T);
    } catch { /* unreadable draft: start fresh */ }
    // Restoring from storage after hydration: the server render can't see sessionStorage.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setReady(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per visit
  }, [key]);

  useEffect(() => {
    if (!ready) return; // renders before the restore would overwrite the saved draft
    try {
      if (value == null) sessionStorage.removeItem(key);
      else sessionStorage.setItem(key, JSON.stringify(value));
    } catch {
      // shortcut: storage full (several big photos) drops the whole draft rather than keep an older one.
      try { sessionStorage.removeItem(key); } catch { /* private mode */ }
    }
  }, [key, ready, value]);
}
