"use client";

// Cloudflare Turnstile check for the email sign-in form. Supabase checks the token
// (Auth > Bot and Abuse Protection), so a script can't burn the project's email quota.
// The script loads only when this is shown, which is once the owner starts on the email
// form: Google sign-in never loads anything from Cloudflare.
import { useEffect, useRef } from "react";

export const TURNSTILE_SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? "";

const SCRIPT_SRC = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";

interface TurnstileApi {
  render: (el: HTMLElement, options: Record<string, unknown>) => string;
  reset: (id: string) => void;
  remove: (id: string) => void;
}

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

let loading: Promise<TurnstileApi> | null = null;

function loadTurnstile(): Promise<TurnstileApi> {
  if (window.turnstile) return Promise.resolve(window.turnstile);
  if (!loading) {
    loading = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = SCRIPT_SRC;
      script.async = true;
      script.onload = () => (window.turnstile ? resolve(window.turnstile) : reject(new Error("turnstile")));
      script.onerror = () => {
        loading = null;
        script.remove();
        reject(new Error("turnstile"));
      };
      document.head.appendChild(script);
    });
  }
  return loading;
}

// Turnstile's own language codes for the screen languages.
const LANGUAGE: Record<string, string> = { ms: "ms", en: "en", zh: "zh-cn" };

export function Turnstile({
  lang,
  resetKey,
  onToken,
  onError,
}: {
  lang: string;
  resetKey: number; // change it to get a fresh token (each token works once)
  onToken: (token: string) => void;
  onError: () => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const widget = useRef<string | null>(null);
  // Latest callbacks without re-rendering the widget when they change.
  const handlers = useRef({ onToken, onError });
  useEffect(() => {
    handlers.current = { onToken, onError };
  });

  useEffect(() => {
    let cancelled = false;
    loadTurnstile()
      .then((api) => {
        if (cancelled || !box.current || widget.current) return;
        widget.current = api.render(box.current, {
          sitekey: TURNSTILE_SITE_KEY,
          language: LANGUAGE[lang] ?? "auto",
          theme: document.documentElement.dataset.theme === "dark" ? "dark" : "light",
          size: "flexible",
          action: "email-signin",
          callback: (token: string) => handlers.current.onToken(token),
          "expired-callback": () => handlers.current.onToken(""),
          "error-callback": () => {
            handlers.current.onToken("");
            handlers.current.onError();
          },
        });
      })
      .catch(() => {
        if (!cancelled) handlers.current.onError();
      });
    return () => {
      cancelled = true;
      if (widget.current) window.turnstile?.remove(widget.current);
      widget.current = null;
    };
  }, [lang]);

  useEffect(() => {
    if (resetKey === 0 || !widget.current) return;
    handlers.current.onToken("");
    window.turnstile?.reset(widget.current);
  }, [resetKey]);

  return <div ref={box} className="mt-3 min-h-[65px]" />;
}
