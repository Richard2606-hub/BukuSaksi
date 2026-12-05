"use client";

import { ModuleShell } from "@/app/module-shell";
import { QuotaNote, useQuota } from "@/app/quota-note";
import { toneCheck as checkTone } from "@/lib/pengawal";
import { useEffect, useState } from "react";

interface Customer { id: string; nickname: string; balance_sen: number }

export default function RemindersPage() {
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [tone, setTone] = useState<"lembut" | "biasa" | "tegas">("lembut");
  const [language, setLanguage] = useState<"bm" | "english" | "manglish">("bm");
  const [draft, setDraft] = useState<string | null>(null);
  const [toneCheck, setToneCheck] = useState<{ ok: boolean; problems: string[] } | null>(null);
  const [waLink, setWaLink] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [quota, setQuota] = useQuota("reminder");

  useEffect(() => {
    fetch("/api/entries", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "summary" }),
    })
      .then((r) => r.json())
      .then((d) => setCustomers((d.customers ?? []).filter((c: Customer) => c.balance_sen > 0)));
  }, []);

  async function draftReminder() {
    if (!selected) return;
    setBusy(true); setError(""); setDraft(null); setToneCheck(null); setCopied(false);
    const res = await fetch("/api/reminder", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ customer_id: selected, tone, language }),
    });
    const json = await res.json();
    setBusy(false);
    setQuota(json.quota);
    if (json.draft) {
      setDraft(json.draft);
      setToneCheck(json.tone_check ?? null);
      setWaLink(json.wa_link ?? null);
    } else {
      setError(json.error ?? "gagal");
    }
  }

  function onDraftChange(next: string) {
    setDraft(next);
    setCopied(false);
    const others = customers.filter((c) => c.id !== selected).map((c) => c.nickname);
    setToneCheck(checkTone(next, others));
  }

  async function copyDraft() {
    if (!draft) return;
    try {
      await navigator.clipboard.writeText(draft);
      setCopied(true);
    } catch {
      // Clipboard unavailable: textarea remains selectable.
    }
  }

  return (
    <ModuleShell title="Peringatan" path="/reminders">
      <QuotaNote quota={quota} />

      <label htmlFor="recipient" className="text-sm text-[var(--text)]">Pelanggan (ada baki):</label>
      <select id="recipient" value={selected ?? ""} onChange={(e) => setSelected(e.target.value)} className="mt-1 w-full rounded-xl border border-[var(--border)] p-3">
        <option value="">— pilih —</option>
        {customers.map((c) => (
          <option key={c.id} value={c.id}>{c.nickname} · RM{(c.balance_sen / 100).toFixed(2)}</option>
        ))}
      </select>

      <p className="field-heading">Nada</p>
      <div className="mt-3 grid grid-cols-3 gap-2">
        {([["lembut", "Lembut"], ["biasa", "Biasa"], ["tegas", "Tegas"]] as const).map(([t, label]) => (
          <button key={t} aria-pressed={tone === t} onClick={() => setTone(t)}
            className={`rounded-xl py-2 text-sm font-medium ${tone === t ? "mod-button" : "surface border"}`}>
            {label}
          </button>
        ))}
      </div>
      <p className="field-heading">Bahasa</p>
      <div className="mt-2 grid grid-cols-3 gap-2">
        {([["bm", "BM"], ["english", "English"], ["manglish", "Manglish"]] as const).map(([l, label]) => (
          <button key={l} aria-pressed={language === l} onClick={() => setLanguage(l)}
            className={`rounded-xl py-2 text-sm font-medium ${language === l ? "mod-button" : "surface border"}`}>
            {label}
          </button>
        ))}
      </div>

      <button onClick={draftReminder} disabled={!selected || busy}
        className="mt-4 w-full rounded-xl mod-button py-3 font-semibold disabled:opacity-40">
        {busy ? "…" : "Draf peringatan"}
      </button>

      {error && <p className="mt-3 mod-error-text text-sm">{error}</p>}

      {draft && (
        <div className="mt-6 rounded-xl surface border p-4">
          <p className="text-sm text-muted mb-2">Pratonton mesej</p>
          <textarea aria-label="Pratonton mesej" value={draft} onChange={(e) => onDraftChange(e.target.value)} rows={5} className="w-full rounded-lg border border-[var(--border)] p-3 text-sm" />
          {toneCheck && !toneCheck.ok && (
            <p className="mt-2 text-xs mod-error-text">
              ⚠️ Semak nada: {toneCheck.problems.join(", ")}. Sila ubah mesej sebelum hantar.
            </p>
          )}
          {toneCheck?.ok && <p className="mt-2 text-xs mod-success-text">Semak nada lulus — tiada ugutan, memalukan atau pelanggan lain.</p>}
          {waLink ? (
            toneCheck && !toneCheck.ok ? (
              <span className="mt-3 block text-center rounded-xl mod-button py-3 font-semibold opacity-40 cursor-not-allowed">
                Buka WhatsApp
              </span>
            ) : (
              <a href={waLink.split("?")[0] + "?text=" + encodeURIComponent(draft)} target="_blank" rel="noreferrer" className="mt-3 block text-center rounded-xl mod-button py-3 font-semibold">
                Buka WhatsApp
              </a>
            )
          ) : (
            <div className="mt-3">
              <button type="button" onClick={copyDraft} className="w-full rounded-xl mod-button py-3 font-semibold">
                {copied ? "Mesej disalin" : "Salin mesej peringatan"}
              </button>
              <p className="text-xs text-muted mt-1 text-center">Tiada nombor WhatsApp pelanggan — salin dan hantar secara manual.</p>
            </div>
          )}
        </div>
      )}
    </ModuleShell>
  );
}
