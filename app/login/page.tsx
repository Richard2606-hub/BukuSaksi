"use client";

import { useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";

function LoginForm() {
  const params = useSearchParams();
  const next = params.get("next") ?? "/";
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function send() {
    setBusy(true); setError("");
    const res = await fetch("/api/auth/signin", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email }),
    });
    const json = await res.json();
    setBusy(false);
    if (res.ok) setSent(true);
    else setError(json.error ?? "Ralat");
  }

  return (
    <main className="min-h-screen px-4 py-8 max-w-md mx-auto flex flex-col justify-center">
      <header className="text-center mb-8">
        <h1 className="text-2xl font-bold text-[var(--text)]">Log Masuk Pemilik</h1>
        <p className="text-muted text-sm mt-1">Pautan log masuk dihantar ke emel anda.</p>
      </header>

      {sent ? (
        <div className="rounded-2xl surface border p-6 text-center">
          <p className="text-3xl">📬</p>
          <p className="font-semibold mt-2">Semak emel anda</p>
          <p className="text-sm text-muted mt-1">
            Kami hantar pautan log masuk ke <b>{email}</b>. Klik pautan itu untuk masuk.
          </p>
          <Link href="/" className="text-blue-400 text-sm underline mt-4 inline-block">← Kembali</Link>
        </div>
      ) : (
        <div className="rounded-2xl surface border p-6">
          <label className="text-sm text-[var(--text)]">Emel</label>
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="pemilik@kedai.com"
            className="mt-1 w-full rounded-xl border border-[var(--border)] p-3 text-lg"
            onKeyDown={(e) => e.key === "Enter" && email && send()}
          />
          {error && <p className="text-red-400 text-sm mt-2">{error}</p>}
          <button
            onClick={send}
            disabled={!email.includes("@") || busy}
            className="mt-4 w-full rounded-xl bg-blue-600 text-white py-3 font-semibold disabled:opacity-40"
          >
            {busy ? "Menghantar…" : "Hantar pautan log masuk"}
          </button>
          <p className="text-xs text-muted mt-3">
            Tiada kata laluan. Pelanggan tidak perlu log masuk — pautan WhatsApp sahaja cukup.
          </p>
          <input type="hidden" value={next} />
        </div>
      )}
    </main>
  );
}

export default function LoginPage() {
  return (
    <Suspense>
      <LoginForm />
    </Suspense>
  );
}
