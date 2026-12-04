"use client";

import { useCallback, useEffect, useState } from "react";
import { verifyChain, ChainIssue, ChainEntry } from "@/lib/chain";

interface PageData {
  shop_name: string;
  customer: { nickname: string };
  view_token: string;
  is_confirm_token: boolean;
  balance_sen: number;
  entries: ChainEntry[];
  pending: { id: string; amount_sen: number; items: { name: string; qty: number }[]; code: string } | null;
}

function rm(sen: number): string {
  return `RM${(Math.abs(sen) / 100).toFixed(2)}`;
}

const TYPE_LABEL: Record<string, string> = {
  opening: "Baki awal",
  debt: "Hutang",
  payment: "Bayaran",
  receipt: "Resit",
  confirm: "Disahkan",
  dispute: "Tidak bersetuju",
  correction: "Pembetulan",
};

export default function CustomerPage({ params }: { params: Promise<{ token: string }> }) {
  const [token, setToken] = useState<string | null>(null);
  // Confirmed via a one-time link? Swap to the permanent view link so the page
  // keeps working after every confirm token is spent (BUG 4).
  const [activeToken, setActiveToken] = useState<string | null>(null);
  const [data, setData] = useState<PageData | null>(null);
  const [error, setError] = useState("");
  const [issues, setIssues] = useState<ChainIssue[] | null>(null);
  const [checking, setChecking] = useState(false);
  const [decided, setDecided] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    params.then((p) => setToken(p.token));
  }, [params]);

  const load = useCallback(async (t: string) => {
    const res = await fetch(`/api/confirm?token=${t}`);
    if (!res.ok) {
      setError("Pautan tidak sah.");
      return;
    }
    const json: PageData = await res.json();
    setData(json);
    setActiveToken(json.view_token ?? t);
  }, []);

  useEffect(() => {
    if (token) load(token);
  }, [token, load]);

  // Semak: the browser downloads every entry and recomputes every hash itself with Web Crypto.
  async function semak() {
    if (!activeToken) return;
    setChecking(true);
    const res = await fetch("/api/confirm", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token: activeToken }),
    });
    const json = await res.json();
    const browserIssues = await verifyChain(json.entries);
    setIssues(browserIssues);
    setChecking(false);
  }

  async function decide(decision: "confirm" | "dispute") {
    // Confirm/dispute requires the one-time confirm token, not the view token.
    if (!token || !data?.pending || !data.is_confirm_token) return;
    setBusy(true);
    const res = await fetch("/api/confirm", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token, decision }),
    });
    const json = await res.json();
    setBusy(false);
    if (res.ok) {
      setDecided(json.type);
      // The one-time token is spent: continue on the permanent view link.
      if (json.view_url) {
        const viewToken = json.view_url.split("/c/")[1];
        if (viewToken) setActiveToken(viewToken);
      }
      load(json.view_url ? json.view_url.split("/c/")[1] : token);
    } else {
      setError(json.error ?? "Ralat");
    }
  }

  if (error && !data) {
    return (
      <main className="min-h-screen flex items-center justify-center p-6">
        <p className="text-red-400 font-medium">{error}</p>
      </main>
    );
  }
  if (!data) {
    return <main className="min-h-screen flex items-center justify-center"><p className="text-muted">Memuat…</p></main>;
  }

  return (
    <main className="min-h-screen px-4 py-8 max-w-md sm:max-w-lg mx-auto pb-16">
      <header className="text-center mb-6">
        <p className="text-sm text-muted">{data.shop_name}</p>
        <h1 className="text-2xl font-bold">Hai, {data.customer.nickname} 👋</h1>
        <div className="mt-4 rounded-2xl surface border p-6">
          <p className="text-xs text-muted">Baki anda</p>
          <p className={`text-4xl font-bold ${data.balance_sen > 0 ? "text-[var(--text)]" : "text-emerald-500"}`}>
            {rm(data.balance_sen)}
          </p>
        </div>
      </header>

      {data.pending && data.is_confirm_token && !decided && (
        <section className="rounded-2xl bg-amber-500/10 border-2 border-amber-500 p-5 mb-6">
          <p className="text-sm text-amber-300 font-medium mb-2">Rekod baharu menunggu pengesahan anda:</p>
          <p className="text-3xl font-bold text-amber-200">{rm(data.pending.amount_sen)}</p>
          {data.pending.items.length > 0 && (
            <ul className="text-sm text-amber-300 mt-2">
              {data.pending.items.map((i, idx) => (
                <li key={idx}>• {i.name} x{i.qty}</li>
              ))}
            </ul>
          )}
          <p className="text-xs text-amber-300 mt-2">Kod resit: <span className="font-mono font-bold">{data.pending.code}</span></p>
          <p className="text-xs text-amber-300 mt-1">Tekan hanya jika jumlah ini betul. Rekod ini akan dimeterai dan tak boleh diubah.</p>
          <div className="grid grid-cols-2 gap-3 mt-4">
            <button onClick={() => decide("confirm")} disabled={busy}
              className="rounded-xl bg-emerald-600 text-white py-4 font-bold disabled:opacity-40">
              ✅ Ya, betul
            </button>
            <button onClick={() => decide("dispute")} disabled={busy}
              className="rounded-xl bg-red-600 text-white py-4 font-bold disabled:opacity-40">
              ❌ Tak betul
            </button>
          </div>
        </section>
      )}

      {decided === "confirm" && (
        <div className="rounded-2xl bg-emerald-900/30 border border-emerald-600 p-5 mb-6 text-center">
          <p className="font-bold text-emerald-300">Terima kasih! Rekod telah disahkan dan dimeterai ✅</p>
        </div>
      )}
      {decided === "dispute" && (
        <div className="rounded-2xl bg-red-900/30 border border-red-500 p-5 mb-6 text-center">
          <p className="font-bold text-red-300">Pemilik kedai akan hubungi anda untuk berbincang.</p>
        </div>
      )}

      {!data.is_confirm_token && !decided && (
        <p className="text-xs text-muted mb-6 text-center">
          Pautan kekal anda — simpan untuk semak baki bila-bila masa. Pengesahan hutang baharu datang melalui WhatsApp.
        </p>
      )}

      <section>
        <div className="flex justify-between items-center mb-2">
          <h2 className="font-semibold">Sejarah</h2>
          <button onClick={semak} disabled={checking}
            className="rounded-lg bg-slate-700 text-white px-3 py-1.5 text-sm font-medium disabled:opacity-40">
            {checking ? "…" : "🔍 Semak"}
          </button>
        </div>

        {issues && (
          <div className={`rounded-xl p-4 mb-3 text-sm ${issues.length === 0 ? "bg-emerald-900/30 border border-emerald-600 text-emerald-300" : "bg-red-900/30 border-2 border-red-500 text-red-300"}`}>
            {issues.length === 0
              ? "✅ Disemak dalam pelayar anda: semua hash dan kod resit sepadan. Rekod ini utuh."
              : `⚠️ RANTAI ROSAK pada ${issues.length} catatan: ${issues.map((i) => `#seq ${i.seq} (${i.problem})`).join(", ")}`}
          </div>
        )}

        <ul className="space-y-2">
          {data.entries.map((e) => (
            <li key={e.id} className={`rounded-xl surface border p-3 flex justify-between items-center ${issues?.some((i) => i.seq === e.seq) ? "border-red-500 bg-red-50" : "border-[var(--border)]"}`}>
              <div>
                <p className="font-medium text-sm">{TYPE_LABEL[e.type] ?? e.type}</p>
                {e.items.length > 0 && <p className="text-xs text-muted">{e.items.map((i) => `${i.name} x${i.qty}`).join(", ")}</p>}
                <p className="text-xs text-muted">{new Date(e.created_at).toLocaleDateString("en-MY")}</p>
              </div>
              <div className="text-right">
                <p className={`font-bold ${e.type === "payment" || e.type === "receipt" ? "text-emerald-500" : e.type === "confirm" || e.type === "dispute" ? "text-muted text-sm" : "text-[var(--text)]"}`}>
                  {e.type === "confirm" || e.type === "dispute" ? "" : `${e.amount_sen < 0 ? "-" : ""}${rm(e.amount_sen)}`}
                </p>
                <p className="text-xs font-mono text-muted">{e.hash.slice(0, 8).toUpperCase()}</p>
              </div>
            </li>
          ))}
        </ul>
        {data.entries.length === 0 && <p className="text-muted text-sm mt-4">Tiada rekod lagi.</p>}
      </section>

      <p className="text-xs text-muted mt-8 text-center">
        Rekod ini dikongsi oleh anda dan pemilik kedai. Ia bukan dokumen undang-undang.
      </p>
    </main>
  );
}
