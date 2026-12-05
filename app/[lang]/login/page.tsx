"use client";

import { ModuleShell } from "@/app/module-shell";
import { useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";

// Set by /api/auth/callback when a sign-in link fails.
const CALLBACK_ERRORS: Record<string, string> = {
  link: "Pautan log masuk tidak sah atau sudah tamat. Minta pautan baharu, dan buka dalam pelayar yang sama.",
  not_allowed: "Emel ini tidak dibenarkan log masuk.",
};

function LoginForm() {
  const params = useSearchParams();
  const next = params.get("next") ?? "/";
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [error, setError] = useState(() => CALLBACK_ERRORS[params.get("error") ?? ""] ?? "");
  const [busy, setBusy] = useState(false);

  async function send() {
    if (!email.includes("@")) {
      setError("Masukkan emel yang betul, cth pemilik@kedai.com.");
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
    else setError(json.error ?? "Ralat");
  }

  return (
    <ModuleShell title="Log masuk pemilik" path="/login">
      <header className="mb-4">
        <p className="text-muted text-sm mt-1">Pautan log masuk dihantar ke emel anda.</p>
      </header>

      {sent ? (
        <div className="rounded-2xl surface border p-6 text-center">
          <p className="text-3xl">📬</p>
          <p className="font-semibold mt-2">Semak emel anda</p>
          <p className="text-sm text-muted mt-1">
            Kami hantar pautan log masuk ke <b>{email}</b>. Klik pautan itu untuk masuk.
          </p>
          <Link href="/" className="mod-link text-sm underline mt-4 inline-block">← Kembali</Link>
        </div>
      ) : (
        <div className="rounded-2xl surface border p-6">
          <label htmlFor="owner-email" className="text-sm text-[var(--text)]">Emel</label>
          <input
            id="owner-email" autoComplete="email" type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="pemilik@kedai.com"
            className="mt-1 w-full rounded-xl border border-[var(--border)] p-3 text-lg"
            onKeyDown={(e) => e.key === "Enter" && !busy && send()}
          />
          {error && <p className="mod-error-text text-sm mt-2">{error}</p>}
          <button
            onClick={send}
            disabled={busy}
            className="mt-4 w-full rounded-xl mod-button py-3 font-semibold disabled:opacity-40"
          >
            {busy ? "Menghantar…" : "Hantar pautan log masuk"}
          </button>
          <p className="text-xs text-muted mt-3">
            Tiada kata laluan. Pelanggan tidak perlu log masuk — pautan WhatsApp sahaja cukup.
          </p>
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
