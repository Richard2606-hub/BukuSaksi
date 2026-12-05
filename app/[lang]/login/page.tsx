"use client";

import { ModuleShell } from "@/app/module-shell";
import { bold, useT } from "@/app/i18n-provider";
import { fmt } from "@/lib/i18n";
import { useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";

function LoginForm() {
  const { t } = useT();
  const params = useSearchParams();
  const next = params.get("next") ?? "/";
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  // ?error= is set by /api/auth/callback when a sign-in link fails.
  const [error, setError] = useState(() => {
    const code = params.get("error");
    return code === "link" ? t.login.linkError : code === "not_allowed" ? t.errors.notAllowedEmail : "";
  });
  const [busy, setBusy] = useState(false);

  async function send() {
    if (!email.includes("@")) {
      setError(t.login.emailInvalid);
      document.getElementById("owner-email")?.focus();
      return;
    }
    setBusy(true); setError("");
    const res = await fetch("/api/auth/signin", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, next }),
    });
    const json = await res.json();
    setBusy(false);
    if (res.ok) setSent(true);
    else setError(json.error ?? t.common.error);
  }

  return (
    <ModuleShell title={t.login.title} path="/login">
      <header className="mb-4">
        <p className="text-muted text-sm mt-1">{t.login.intro}</p>
      </header>

      {sent ? (
        <div className="rounded-2xl surface border p-6 text-center">
          <p className="text-3xl">📬</p>
          <p className="font-semibold mt-2">{t.login.checkEmail}</p>
          <p className="text-sm text-muted mt-1">{bold(fmt(t.login.sentTo, { email }))}</p>
          <Link href="/" className="mod-link text-sm underline mt-4 inline-block">{t.common.back}</Link>
        </div>
      ) : (
        <div className="rounded-2xl surface border p-6">
          <label htmlFor="owner-email" className="text-sm text-[var(--text)]">{t.login.email}</label>
          <input
            id="owner-email" autoComplete="email" type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder={t.login.emailPlaceholder}
            className="mt-1 w-full rounded-xl border border-[var(--border)] p-3 text-lg"
            onKeyDown={(e) => e.key === "Enter" && !busy && send()}
          />
          {error && <p className="mod-error-text text-sm mt-2">{error}</p>}
          <button
            onClick={send}
            disabled={busy}
            className="mt-4 w-full rounded-xl mod-button py-3 font-semibold disabled:opacity-40"
          >
            {busy ? t.login.sending : t.login.send}
          </button>
          <p className="text-xs text-muted mt-3">{t.login.noPassword}</p>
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
