"use client";

import { ModuleShell } from "@/app/module-shell";
import { useCallback, useEffect, useState } from "react";
import { verifyChain, ChainIssue, ChainEntry } from "@/lib/chain";

interface PageData {
  shop_name: string;
  customer: { nickname: string };
  view_token: string;
  is_confirm_token: boolean;
  balance_sen: number;
  entries: ChainEntry[];
  pending: { id: string; amount_sen: number; items: { name: string; qty: number; price_sen: number }[]; code: string } | null;
}

function rm(sen: number): string {
  return `${sen < 0 ? "-" : ""}RM${(Math.abs(sen) / 100).toFixed(2)}`;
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
    if (!token) return;
    let alive = true;
    fetch(`/api/confirm?token=${token}`)
      .then(async (res) => {
        if (!alive) return;
        if (!res.ok) {
          setError("Pautan tidak sah.");
          return;
        }
        const json: PageData = await res.json();
        if (!alive) return;
        setData(json);
        setActiveToken(json.view_token ?? token);
      })
      .catch(() => {
        if (alive) setError("Pautan tidak sah.");
      });
    return () => { alive = false; };
  }, [token]);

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
      <ModuleShell title="Rekod pelanggan" customer>
        <p className="mod-error-text font-medium">{error}</p>
      </ModuleShell>
    );
  }
  if (!data) {
    return <ModuleShell title="Rekod pelanggan" customer><p className="text-muted">Memuat…</p></ModuleShell>;
  }

  const pendingEntry = data.entries.find(entry => entry.id === data.pending?.id);

  return (
    <ModuleShell title={data.shop_name} customer>
      <p className="text-muted mb-4">Rekod {data.customer.nickname}</p>
      {data.pending && data.is_confirm_token && !decided && (
        <section className="receipt">
          {pendingEntry && <p className="text-sm text-muted mb-3">{new Date(pendingEntry.created_at).toLocaleDateString("ms-MY", { dateStyle: "long" })}</p>}
          <p className="text-sm mod-warning-text font-medium mb-2">Semak catatan</p>
          <p className="receipt-amount">{rm(data.pending.amount_sen)}</p>
          {data.pending.items.length > 0 && (
            <ul className="text-sm mod-warning-text mt-2">
              {data.pending.items.map((i, idx) => (
                <li key={idx}><span>{i.qty} × {i.name}</span><strong>{rm(i.qty * i.price_sen)}</strong></li>
              ))}
            </ul>
          )}
          <p className="text-xs mod-warning-text mt-2">Kod resit: <span className="font-mono font-bold">{data.pending.code}</span></p>
          <p className="text-xs mod-warning-text mt-1">Adakah jumlah ini betul?</p>
          <div className="grid grid-cols-2 gap-3 mt-4">
            <button onClick={() => decide("confirm")} disabled={busy}
              className="rounded-xl mod-button py-4 font-bold disabled:opacity-40">
              Ya, betul
            </button>
            <button onClick={() => decide("dispute")} disabled={busy}
              className="rounded-xl mod-danger-button py-4 font-bold disabled:opacity-40">
              Tak betul
            </button>
          </div>
        </section>
      )}

      {error && <p role="alert" className="mod-error-text">{error}</p>}
      {decided === "confirm" && (
        <div className="rounded-2xl mod-success border border-emerald-600 p-5 mb-6 text-center">
          <p className="font-bold mod-success-text">Terima kasih! Rekod telah disahkan dan dimeterai</p>
        </div>
      )}
      {decided === "dispute" && (
        <div className="rounded-2xl mod-error border border-red-500 p-5 mb-6 text-center">
          <p className="font-bold mod-error-text">Pemilik kedai akan hubungi anda untuk berbincang.</p>
        </div>
      )}

      {!data.is_confirm_token && !decided && (
        <p className="text-xs text-muted mb-6 text-center">
          Pautan kekal anda — simpan untuk semak baki bila-bila masa. Pengesahan hutang baharu datang melalui WhatsApp.
        </p>
      )}

      <div className="balance-line"><span>Baki keseluruhan</span><strong>{rm(data.balance_sen)}</strong></div>
      <section>
        <div className="flex justify-between items-center mb-2">
          <h2 className="font-semibold">Sejarah</h2>
          <button onClick={semak} disabled={checking}
            className="rounded-lg mod-button px-3 py-1.5 text-sm font-medium disabled:opacity-40">
            {checking ? "…" : "Semak"}
          </button>
        </div>

        {issues && (
          <div className={`rounded-xl p-4 mb-3 text-sm ${issues.length === 0 ? "mod-success border border-emerald-600 mod-success-text" : "mod-error border-2 border-red-500 mod-error-text"}`}>
            {issues.length === 0
              ? "Disemak dalam pelayar anda: semua hash dan kod resit sepadan. Rekod ini utuh."
              : `⚠️ RANTAI ROSAK pada ${issues.length} catatan: ${issues.map((i) => `#seq ${i.seq} (${i.problem})`).join(", ")}`}
          </div>
        )}

        <ul className="space-y-2">
          {data.entries.map((e) => (
            <li key={e.id} className={`rounded-xl surface border p-3 flex justify-between items-center ${issues?.some((i) => i.seq === e.seq) ? "border-red-500 mod-error" : "border-[var(--border)]"}`}>
              <div>
                <p className="font-medium text-sm">{TYPE_LABEL[e.type] ?? e.type}</p>
                {e.items.length > 0 && <p className="text-xs text-muted">{e.items.map((i) => `${i.name} x${i.qty}`).join(", ")}</p>}
                <p className="text-xs text-muted">{new Date(e.created_at).toLocaleDateString("en-MY")}</p>
              </div>
              <div className="text-right">
                <p className={`font-bold ${e.type === "payment" || e.type === "receipt" ? "mod-success-text" : e.type === "confirm" || e.type === "dispute" ? "text-muted text-sm" : "text-[var(--text)]"}`}>
                  {e.type === "confirm" || e.type === "dispute" ? "" : rm(e.amount_sen)}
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
    </ModuleShell>
  );
}
