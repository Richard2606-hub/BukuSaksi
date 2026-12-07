"use client";

import { ModuleShell } from "@/app/module-shell";
import { bold, useT } from "@/app/i18n-provider";
import { fmt } from "@/lib/i18n";
import { useEffect, useState, Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Turnstile, TURNSTILE_SITE_KEY } from "./turnstile";

const COOLDOWN_SECONDS = 60;

function LoginForm() {
  const { t, locale } = useT();
  const l = t.login;
  const params = useSearchParams();
  const next = params.get("next") ?? "/";
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  // ?error= is set by /api/auth/callback or /api/auth/google when sign-in fails.
  const [error, setError] = useState(() => {
    const code = params.get("error");
    return code === "link" ? l.linkError : code === "oauth" ? l.oauthError : code === "not_allowed" ? t.errors.notAllowedEmail : "";
  });
  const [busy, setBusy] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  // Turnstile: shown once the owner starts on the email form, when a site key is set.
  const [emailStarted, setEmailStarted] = useState(false);
  const [captchaToken, setCaptchaToken] = useState("");
  const [captchaReset, setCaptchaReset] = useState(0);
  const needsCaptcha = Boolean(TURNSTILE_SITE_KEY);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setTimeout(() => setCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);

  async function send() {
    if (busy || cooldown > 0) return;
    if (!email.includes("@")) {
      setError(l.emailInvalid);
      document.getElementById("owner-email")?.focus();
      return;
    }
    if (needsCaptcha && !captchaToken) {
      setEmailStarted(true);
      setError(t.errors.captchaNeeded);
      return;
    }
    setBusy(true); setError("");
    try {
      const res = await fetch("/api/auth/signin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, next, captcha_token: captchaToken || undefined }),
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok) {
        setSent(true);
        setCooldown(COOLDOWN_SECONDS);
      } else {
        setError(json.error ?? t.common.errorRetry);
        if (res.status === 429) {
          // Longer waits are in the message; the button only pauses for a minute.
          setCooldown(typeof json.retry_after === "number" ? Math.min(json.retry_after, COOLDOWN_SECONDS) : COOLDOWN_SECONDS);
        }
      }
    } catch {
      setError(t.common.errorRetry);
    } finally {
      setBusy(false);
      // Each token works once: get a fresh one for the next try.
      if (needsCaptcha) setCaptchaReset((n) => n + 1);
    }
  }

  const googleHref = `/api/auth/google?next=${encodeURIComponent(next)}`;

  return (
    <ModuleShell title={l.title} path="/login" noNav>
      <header className="mb-4">
        <p className="text-muted text-sm mt-1">{l.intro}</p>
      </header>

      {sent ? (
        <div className="rounded-2xl surface border p-6 text-center">
          <p className="text-3xl">📬</p>
          <p className="font-semibold mt-2">{l.checkEmail}</p>
          <p className="text-sm text-muted mt-1">{bold(fmt(l.sentTo, { email }))}</p>
          <p className="text-xs text-muted mt-3">{l.phoneTip}</p>
          <div className="mt-4 flex flex-col gap-2">
            <a href={googleHref} className="btn btn-secondary">{l.google}</a>
            <button type="button" onClick={() => setSent(false)} disabled={cooldown > 0} className="btn btn-quiet">
              {cooldown > 0 ? fmt(l.resendIn, { secs: cooldown }) : l.resend}
            </button>
          </div>
          <Link href="/" className="mod-link text-sm underline mt-4 inline-block">{t.common.back}</Link>
        </div>
      ) : (
        <div className="rounded-2xl surface border p-6">
          <a href={googleHref} className="btn btn-primary">{l.google}</a>
          <p className="text-xs text-muted text-center mt-2">{l.googleHint}</p>

          <div className="border-t border-[var(--border)] mt-5 pt-4">
            <label htmlFor="owner-email" className="text-sm text-[var(--text)]">{l.orEmail}</label>
            <input
              id="owner-email" autoComplete="email" type="email"
              value={email}
              onChange={(e) => { setEmail(e.target.value); setError(""); setEmailStarted(true); }}
              onFocus={() => setEmailStarted(true)}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? "owner-email-error" : undefined}
              placeholder={l.emailPlaceholder}
              className="mt-1 w-full rounded-xl border border-[var(--border)] p-3 text-lg"
              onKeyDown={(e) => e.key === "Enter" && send()}
            />
            {needsCaptcha && emailStarted && (
              <Turnstile
                lang={locale}
                resetKey={captchaReset}
                onToken={setCaptchaToken}
                onError={() => setError(t.errors.captchaFailed)}
              />
            )}
            {error && <p id="owner-email-error" role="alert" className="mod-error-text text-sm mt-2">{error}</p>}
            <button onClick={send} disabled={busy || cooldown > 0} className="btn btn-secondary mt-4">
              {busy ? l.sending : cooldown > 0 ? fmt(l.wait, { secs: cooldown }) : l.send}
            </button>
            <p className="text-xs text-muted mt-3">{l.noPassword}</p>
            <p className="text-xs text-muted mt-2">
              {l.privacyNote} <Link href="/privacy" className="mod-link underline">{t.privacy.title}</Link>
            </p>
          </div>
        </div>
      )}
    </ModuleShell>
  );
}

export default function LoginPage() {
  return (
    <Suspense>
      <LoginForm />
    </Suspense>
  );
}
