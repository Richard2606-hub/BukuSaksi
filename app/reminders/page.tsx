"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

interface Customer { id: string; nickname: string; balance_sen: number }

export default function RemindersPage() {
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [tone, setTone] = useState<"lembut" | "biasa" | "tegas">("lembut");
  const [language, setLanguage] = useState<"bm" | "english" | "manglish">("bm");
  const [draft, setDraft] = useState<string | null>(null);
  const [toneCheck, setToneCheck] = useState<{ ok: boolean; problems: string[] } | null>(null);
  const [waLink, setWaLink] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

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
    setBusy(true); setError(""); setDraft(null); setToneCheck(null);
    const res = await fetch("/api/reminder", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ customer_id: selected, tone, language }),
    });
    const json = await res.json();
    setBusy(false);
    if (json.draft) {
      setDraft(json.draft);
      setToneCheck(json.tone_check ?? null);
      setWaLink(json.wa_link ?? null);
    } else {
      setError(json.error ?? "gagal");
    }
  }

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-8 max-w-md sm:max-w-lg mx-auto">
      <div className="flex items-center gap-2 mb-4">
        <Link href="/" className="text-blue-600">← Utama</Link>
        <h1 className="text-xl font-bold">Peringatan</h1>
      </div>

      <label className="text-sm text-slate-600">Pelanggan (ada baki):</label>
      <select value={selected ?? ""} onChange={(e) => setSelected(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-300 p-3">
        <option value="">— pilih —</option>
        {customers.map((c) => (
          <option key={c.id} value={c.id}>{c.nickname} · RM{(c.balance_sen / 100).toFixed(2)}</option>
        ))}
      </select>

      <div className="mt-3 grid grid-cols-3 gap-2">
        {(["lembut", "biasa", "tegas"] as const).map((t) => (
          <button key={t} onClick={() => setTone(t)}
            className={`rounded-xl py-2 text-sm font-medium ${tone === t ? "bg-amber-500 text-white" : "bg-white border"}`}>
            {t}
          </button>
        ))}
      </div>
      <div className="mt-2 grid grid-cols-3 gap-2">
        {(["bm", "english", "manglish"] as const).map((l) => (
          <button key={l} onClick={() => setLanguage(l)}
            className={`rounded-xl py-2 text-sm font-medium ${language === l ? "bg-blue-600 text-white" : "bg-white border"}`}>
            {l}
          </button>
        ))}
      </div>

      <button onClick={draftReminder} disabled={!selected || busy}
        className="mt-4 w-full rounded-xl bg-amber-500 text-white py-3 font-semibold disabled:opacity-40">
        {busy ? "…" : "Draf peringatan"}
      </button>

      {error && <p className="mt-3 text-red-600 text-sm">{error}</p>}

      {draft && (
        <div className="mt-6 rounded-xl bg-white border p-4">
          <p className="text-sm text-slate-500 mb-2">Edit sebelum hantar:</p>
          <textarea value={draft} onChange={(e) => setDraft(e.target.value)} rows={5} className="w-full rounded-lg border border-slate-300 p-3 text-sm" />
          {toneCheck && !toneCheck.ok && (
            <p className="mt-2 text-xs text-red-600">
              ⚠️ Semak nada: {toneCheck.problems.join(", ")}
            </p>
          )}
          {toneCheck?.ok && <p className="mt-2 text-xs text-emerald-600">✅ Semak nada lulus — tiada ugutan, memalukan atau pelanggan lain.</p>}
          {waLink && (
            <a href={waLink} target="_blank" rel="noreferrer" className="mt-3 block text-center rounded-xl bg-green-600 text-white py-3 font-semibold">
              💬 Hantar di WhatsApp
            </a>
          )}
        </div>
      )}
    </main>
  );
}
