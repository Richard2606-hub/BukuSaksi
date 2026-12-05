"use client";

import { ModuleShell } from "@/app/module-shell";
import { useEffect, useState, Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";

// Set by /api/auth/callback or /api/auth/google when sign-in fails.
const CALLBACK_ERRORS: Record<string, string> = {
  link: "Pautan log masuk tidak sah atau sudah tamat. Minta pautan baharu, dan buka dalam pelayar yang sama (atau log masuk dengan Google).",
  oauth: "Log masuk Google gagal. Sila cuba lagi.",
  not_allowed: "Emel ini tidak dibenarkan log masuk.",
};

const COOLDOWN_SECONDS = 60;

function LoginForm() {
  const params = useSearchParams();
  const next = params.get("next") ?? "/";
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [error, setError] = useState(() => CALLBACK_ERRORS[params.get("error") ?? ""] ?? "");
  const [busy, setBusy] = useState(false);
  const [cooldown, setCooldown] = useState(0);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  async function send() {
    if (busy || cooldown > 0) return;
    setBusy(true); setError("");
    try {
      const res = await fetch("/api/auth/signin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, next }),
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok) {
        setSent(true);
        setCooldown(COOLDOWN_SECONDS);
      } else {
        setError(json.error ?? "Ralat");
        if (res.status === 429) {
          setCooldown(typeof json.retry_after === "number" ? json.retry_after : COOLDOWN_SECONDS);
        }
      }
    } catch {
      setError("Gagal menghubungi pelayan. Sila cuba lagi.");
    } finally {
      setBusy(false);
    }
  }

  const googleHref = `/api/auth/google?next=${encodeURIComponent(next)}`;

  return (
    <ModuleShell title="Log masuk pemilik" path="/login">
      <header className="mb-4">
        <p className="text-muted text-sm mt-1">Pilih cara log masuk yang paling mudah untuk anda.</p>
      </header>

      {sent ? (
        <div className="rounded-2xl surface border p-6 text-center">
          <p className="text-3xl">📬</p>
          <p className="font-semibold mt-2">Semak emel anda</p>
          <p className="text-sm text-muted mt-1">
            Kami hantar pautan log masuk ke <b>{email}</b>. Buka pautan itu dalam pelayar yang sama.
          </p>
          <p className="text-xs text-muted mt-3">
            Tip telefon: jika pautan dibuka dalam app lain (seperti WhatsApp/Gmail) dan gagal, pilih &quot;Buka dalam Chrome/Safari&quot; atau guna Google di bawah.
          </p>
          <div className="mt-4 flex flex-col gap-2">
            <a href={googleHref} className="w-full rounded-xl surface border py-3 font-semibold text-center block">
              Log masuk dengan Google
            </a>
            <button
              type="button"
              onClick={() => setSent(false)}
              disabled={cooldown > 0}
              className="text-sm mod-link underline disabled:opacity-40"
            >
              {cooldown > 0 ? `Hantar semula dalam ${cooldown}s` : "Cuba emel lain / hantar semula"}
            </button>
          </div>
          <Link href="/" className="mod-link text-sm underline mt-4 inline-block">← Kembali</Link>
        </div>
      ) : (
        <div className="rounded-2xl surface border p-6 space-y-4">
          <a
            href={googleHref}
            className="block w-full text-center rounded-xl mod-button py-3 font-semibold"
          >
            Log masuk dengan Google
          </a>
          <p className="text-xs text-muted text-center">
            Disyorkan di telefon — tiada had emel dan terus masuk dalam pelayar yang sama.
          </p>

          <div className="border-t border-[var(--border)] pt-4">
            <label htmlFor="owner-email" className="text-sm text-[var(--text)]">Atau guna pautan emel</label>
            <input
              id="owner-email" autoComplete="email" type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="pemilik@kedai.com"
              className="mt-1 w-full rounded-xl border border-[var(--border)] p-3 text-lg"
              onKeyDown={(e) => e.key === "Enter" && email.includes("@") && send()}
            />
            {error && <p role="alert" className="mod-error-text text-sm mt-2">{error}</p>}
            <button
              onClick={send}
              disabled={!email.includes("@") || busy || cooldown > 0}
              className="mt-4 w-full rounded-xl surface border py-3 font-semibold disabled:opacity-40"
            >
              {busy ? "Menghantar…" : cooldown > 0 ? `Tunggu ${cooldown}s…` : "Hantar pautan log masuk"}
            </button>
            <p className="text-xs text-muted mt-3">
              Tiada kata laluan. Pelanggan tidak perlu log masuk — pautan WhatsApp sahaja cukup.
            </p>
            <p className="text-xs text-muted mt-2">
              Cara kami mengurus data anda: <Link href="/privacy" className="mod-link underline">Dasar Privasi</Link>.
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
