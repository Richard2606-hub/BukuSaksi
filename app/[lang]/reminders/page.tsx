"use client";

import { senToDisplay } from "@/lib/totals";
import { ModuleShell } from "@/app/module-shell";
import { QuotaNote, useQuota } from "@/app/quota-note";
import { useEffect, useState } from "react";
import Link from "next/link";

interface Customer { id: string; nickname: string; balance_sen: number }

const TONES = [["lembut", "Lembut"], ["biasa", "Biasa"], ["tegas", "Tegas"]] as const;
const LANGUAGES = [["bm", "BM"], ["english", "English"], ["manglish", "Manglish"]] as const;

// lib/pengawal.ts reports problems in English; show them in BM.
const PROBLEM_LABEL: Record<string, string> = {
  "legal threat": "ugutan undang-undang",
  "police threat": "ugutan polis",
  "blacklist threat": "ugutan senarai hitam",
  "collector threat": "ugutan pemungut hutang",
  "escalation threat": "ugutan tindakan",
  "shaming language": "bahasa memalukan",
  "conditional threat": "ugutan bersyarat",
};
const problemLabel = (p: string) =>
  PROBLEM_LABEL[p] ?? p.replace("mentions another customer: ", "sebut pelanggan lain: ");

export default function RemindersPage() {
  const [customers, setCustomers] = useState<Customer[] | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [tone, setTone] = useState<"lembut" | "biasa" | "tegas">("lembut");
  const [language, setLanguage] = useState<"bm" | "english" | "manglish">("bm");
  const [draft, setDraft] = useState<string | null>(null);
  const [toneCheck, setToneCheck] = useState<{ ok: boolean; problems: string[] } | null>(null);
  const [waLink, setWaLink] = useState<string | null>(null);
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
      .then((d) => setCustomers((d.customers ?? []).filter((c: Customer) => c.balance_sen > 0)))
      .catch(() => setError("Gagal memuat pelanggan. Muat semula halaman."));
  }, []);

  async function draftReminder() {
    if (!selected) {
      setError("Pilih pelanggan dahulu.");
      document.getElementById("recipient")?.focus();
      return;
    }
    setBusy(true); setError(""); setDraft(null); setToneCheck(null);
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

  return (
    <ModuleShell title="Peringatan" path="/reminders">
      <QuotaNote quota={quota} />

      {!customers && !error && <p className="text-muted">Memuat…</p>}
      {customers?.length === 0 && (
        <div className="rounded-xl surface border p-5">
          <p className="font-semibold">Tiada pelanggan yang berhutang sekarang.</p>
          <p className="text-sm text-muted mt-1">Peringatan hanya untuk pelanggan yang masih ada baki. Bila ada hutang baharu, ia muncul di sini.</p>
          <Link href="/add-debt" className="mt-4 block text-center rounded-xl mod-button py-3 font-semibold">Catat hutang</Link>
        </div>
      )}

      {customers && customers.length > 0 && (
        <>
          <label htmlFor="recipient" className="text-sm text-[var(--text)]">Pelanggan yang ada baki</label>
          <select id="recipient" value={selected ?? ""} onChange={(e) => { setSelected(e.target.value); setError(""); }} className="mt-1 w-full rounded-xl border border-[var(--border)] p-3">
            <option value="">Pilih pelanggan</option>
            {customers.map((c) => (
              <option key={c.id} value={c.id}>{c.nickname}: {senToDisplay(c.balance_sen)}</option>
            ))}
          </select>

          <p id="tone-label" className="field-heading">Nada</p>
          <div role="group" aria-labelledby="tone-label" className="mt-3 grid grid-cols-3 gap-2">
            {TONES.map(([t, label]) => (
              <button key={t} aria-pressed={tone === t} onClick={() => setTone(t)}
                className={`rounded-xl py-2 text-sm font-medium ${tone === t ? "mod-button" : "surface border"}`}>
                {label}
              </button>
            ))}
          </div>
          <p id="language-label" className="field-heading">Bahasa mesej</p>
          <div role="group" aria-labelledby="language-label" className="mt-2 grid grid-cols-3 gap-2">
            {LANGUAGES.map(([l, label]) => (
              <button key={l} aria-pressed={language === l} onClick={() => setLanguage(l)}
                className={`rounded-xl py-2 text-sm font-medium ${language === l ? "mod-button" : "surface border"}`}>
                {label}
              </button>
            ))}
          </div>

          <button onClick={draftReminder} disabled={busy}
            className="mt-4 w-full rounded-xl mod-button py-3 font-semibold disabled:opacity-40">
            {busy ? "Mendraf…" : "Draf peringatan"}
          </button>
        </>
      )}

      {error && <p className="mt-3 mod-error-text text-sm">{error}</p>}

      {draft && (
        <div className="mt-6 rounded-xl surface border p-4">
          <p className="text-sm text-muted mb-2">Pratonton mesej</p>
          <textarea aria-label="Pratonton mesej" value={draft} onChange={(e) => { setDraft(e.target.value); setToneCheck(null); }} rows={5} className="w-full rounded-lg border border-[var(--border)] p-3 text-sm" />
          {toneCheck && !toneCheck.ok && (
            <p className="mt-2 text-xs mod-error-text">
              Semak nada sebelum hantar: {toneCheck.problems.map(problemLabel).join(", ")}
            </p>
          )}
          {toneCheck?.ok && <p className="mt-2 text-xs mod-success-text">Semak nada lulus — tiada ugutan, memalukan atau pelanggan lain.</p>}
          {waLink && (
            <a href={waLink.split("?")[0] + "?text=" + encodeURIComponent(draft)} target="_blank" rel="noreferrer" className="mt-3 block text-center rounded-xl mod-button py-3 font-semibold">
              Buka WhatsApp
            </a>
          )}
        </div>
      )}
    </ModuleShell>
  );
}
