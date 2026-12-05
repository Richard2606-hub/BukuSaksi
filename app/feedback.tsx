"use client";

import { useEffect, useRef, useState } from "react";
import { useT } from "./i18n-provider";

// Feedback after a tap (plan F4): a short toast, and result cards that come into view.

const EVENT = "bs-toast";

// "Hutang Ali RM8.50 dicatat" at the bottom of the screen for a few seconds.
export function toast(message: string) {
  window.dispatchEvent(new CustomEvent<string>(EVENT, { detail: message }));
}

// Rendered once by ModuleShell. The live region is always in the page, so screen readers announce each toast.
export function Toaster() {
  const [message, setMessage] = useState<{ text: string; id: number } | null>(null);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const show = (e: Event) => {
      setMessage({ text: (e as CustomEvent<string>).detail, id: Date.now() });
      clearTimeout(timer);
      timer = setTimeout(() => setMessage(null), 4000);
    };
    window.addEventListener(EVENT, show);
    return () => { window.removeEventListener(EVENT, show); clearTimeout(timer); };
  }, []);
  return (
    <div role="status" aria-live="polite" className="toast-region">
      {message && <p key={message.id} className="toast">{message.text}</p>}
    </div>
  );
}

// When `key` becomes set (or changes), scroll the element into view and move focus to it,
// so a success card below the fold is seen and read out. Give the element tabIndex={-1}.
export function useReveal<T extends HTMLElement>(key: unknown) {
  const ref = useRef<T>(null);
  useEffect(() => {
    const el = ref.current;
    if (!key || !el) return;
    const smooth = window.matchMedia("(prefers-reduced-motion: no-preference)").matches;
    el.scrollIntoView({ behavior: smooth ? "smooth" : "auto", block: "center" });
    el.focus({ preventScroll: true });
  }, [key]);
  return ref;
}

// A load that failed, said as a failure with a way to retry, never shown as empty data (audit N17).
export function LoadError({ message, onRetry }: { message: string; onRetry: () => void }) {
  const { t } = useT();
  return (
    <p role="alert" className="mod-error-text text-sm flex flex-wrap items-center gap-x-3">
      {message}
      <button type="button" onClick={onRetry} className="mod-link font-semibold underline">{t.common.retry}</button>
    </p>
  );
}

// The tick that draws itself on success cards (motion 3; still when motion is reduced).
export function Tick() {
  return (
    <svg className="tick" width="22" height="22" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
      <path d="M5 12.5l4.5 4.5L19 7.5" />
    </svg>
  );
}
