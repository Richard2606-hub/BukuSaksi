"use client";

import { useCallback, useEffect, useState } from "react";

interface Member { email: string; role: "owner" | "helper"; joined: boolean }
type Invite = "sent" | "has_account" | "rate_limited" | "failed";

const INVITE_NOTE: Record<Invite, { ok: boolean; text: string }> = {
  sent: { ok: true, text: "Emel jemputan telah dihantar kepada mereka." },
  has_account: {
    ok: true,
    text: "Mereka sudah ada akaun, jadi tiada emel jemputan diperlukan. Kedai ini akan muncul bila mereka buka atau muat semula Buku Saksi.",
  },
  rate_limited: {
    ok: false,
    text: "Had emel dicapai buat sementara, jadi jemputan tidak dihantar. Beritahu mereka sendiri: log masuk di laman ini dengan emel tersebut (Google paling mudah).",
  },
  failed: { ok: false, text: "Emel jemputan gagal dihantar — beritahu mereka log masuk di laman ini dengan emel tersebut." },
};

// Who works in this shop. The owner can add up to the helper limit and remove helpers.
// Helpers record debts, bills and reminders; only the owner taps Dah bayar or makes corrections.
export default function HelpersPanel({ isOwner }: { isOwner: boolean }) {
  const [members, setMembers] = useState<Member[] | null>(null);
  const [max, setMax] = useState(2);
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [invite, setInvite] = useState<Invite | null>(null);

  const load = useCallback(async () => {
    const res = await fetch("/api/shop/helpers");
    if (!res.ok) return;
    const json = await res.json();
    setMembers(json.members);
    setMax(json.max_helpers);
  }, []);

  useEffect(() => {
    let alive = true;
    fetch("/api/shop/helpers")
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (!alive || !json) return;
        setMembers(json.members);
        setMax(json.max_helpers);
      })
      .catch(() => {});
    return () => { alive = false; };
  }, []);

  async function send(method: "POST" | "DELETE", target: string) {
    setBusy(true); setError(""); setInvite(null);
    const res = await fetch("/api/shop/helpers", {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: target }),
    });
    const json = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) return setError(json.error ?? "Ralat. Cuba lagi.");
    if (method === "POST") {
      setEmail("");
      setInvite(json.invite in INVITE_NOTE ? json.invite : json.invited ? "sent" : "failed");
    }
    load();
  }

  if (!members) return null;
  const helpers = members.filter((m) => m.role === "helper");

  return (
    <div className="mt-6 pt-4 border-t border-[var(--border)]">
      <p className="text-sm text-muted mb-2">Pembantu ({helpers.length}/{max})</p>
      {helpers.length === 0 && <p className="text-sm text-muted">Belum ada pembantu.</p>}
      <ul className="space-y-2">
        {helpers.map((m) => (
          <li key={m.email} className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border)] p-2.5">
            <span className="min-w-0">
              <span className="block truncate text-sm">{m.email}</span>
              <span className="text-xs text-muted">{m.joined ? "Sudah log masuk" : "Belum log masuk"}</span>
            </span>
            {isOwner && (
              <button
                onClick={() => window.confirm(`Buang ${m.email} sebagai pembantu?`) && send("DELETE", m.email)}
                disabled={busy}
                className="shrink-0 rounded-xl mod-danger-button px-3 py-1.5 text-sm font-medium disabled:opacity-40"
              >
                Buang
              </button>
            )}
          </li>
        ))}
      </ul>

      {isOwner && helpers.length < max && (
        <div className="mt-3">
          <label htmlFor="helper-email" className="text-sm text-[var(--text)]">Tambah pembantu (emel)</label>
          <div className="flex gap-2 mt-1">
            <input
              id="helper-email" type="email" autoComplete="off"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && email.includes("@") && !busy && send("POST", email)}
              placeholder="pembantu@emel.com"
              className="min-w-0 flex-1 rounded-xl border border-[var(--border)] p-2.5"
            />
            <button
              onClick={() => send("POST", email)}
              disabled={!email.includes("@") || busy}
              className="shrink-0 rounded-xl mod-button px-4 font-medium disabled:opacity-40"
            >
              Tambah
            </button>
          </div>
          <p className="text-xs text-muted mt-1">
            Mereka log masuk dengan emel ini. Pembantu boleh catat hutang, bil dan peringatan; hanya pemilik boleh tekan Dah bayar.
          </p>
          {invite && (
            <p role="status" className={`text-xs mt-2 ${INVITE_NOTE[invite].ok ? "text-emerald-500" : "text-amber-500"}`}>
              {INVITE_NOTE[invite].text}
            </p>
          )}
        </div>
      )}
      {error && <p className="mod-error-text text-sm mt-2">{error}</p>}
    </div>
  );
}
