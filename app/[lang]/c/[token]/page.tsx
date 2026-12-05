"use client";

import { fmt, formatDate } from "@/lib/i18n";
import { useT } from "@/app/i18n-provider";
import { senToDisplay } from "@/lib/totals";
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

export default function CustomerPage({ params }: { params: Promise<{ token: string }> }) {
  const { t, locale } = useT();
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

  const load = useCallback(async (tok: string) => {
    const res = await fetch(`/api/confirm?token=${encodeURIComponent(tok)}`);
    if (!res.ok) {
      setError(t.errors.linkInvalid);
      return;
    }
    const json: PageData = await res.json();
    setData(json);
    setActiveToken(json.view_token ?? tok);
  }, [t]);

  useEffect(() => {
    params.then((p) => {
      setToken(p.token);
      return load(p.token);
    });
  }, [params, load]);

  // Semak: the browser downloads every entry and recomputes every hash itself with Web Crypto.
  async function semak() {
    if (!activeToken) return;
    setChecking(true);
    try {
      const res = await fetch("/api/confirm", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: activeToken }),
      });
      const json = await res.json();
      if (!res.ok || !Array.isArray(json.entries)) throw new Error();
      setIssues(await verifyChain(json.entries));
    } catch {
      setError(t.customer.checkFailed);
    } finally {
      setChecking(false);
    }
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
      setError(json.error ?? t.common.error);
    }
  }

  if (error && !data) {
    return (
      <ModuleShell title={t.customer.title} customer>
        <p className="mod-error-text font-medium">{error}</p>
      </ModuleShell>
    );
  }
  if (!data) {
    return <ModuleShell title={t.customer.title} customer><p className="text-muted">{t.common.loading}</p></ModuleShell>;
  }

  const pendingEntry = data.entries.find(entry => entry.id === data.pending?.id);

  return (
    <ModuleShell title={data.shop_name} customer>
      <p className="text-muted mb-4">{fmt(t.customer.recordOf, { name: data.customer.nickname })}</p>
      {data.pending && data.is_confirm_token && !decided && (
        <section className="receipt">
          {pendingEntry && <p className="text-sm text-muted mb-3">{formatDate(pendingEntry.created_at, locale, "long")}</p>}
          <p className="text-sm mod-warning-text font-medium mb-2">{t.customer.reviewEntry}</p>
          <p className="receipt-amount">{senToDisplay(data.pending.amount_sen)}</p>
          {data.pending.items.length > 0 && (
            <ul className="text-sm mod-warning-text mt-2">
              {data.pending.items.map((i, idx) => (
                <li key={idx}><span>{i.qty} × {i.name}</span><strong>{senToDisplay(i.qty * i.price_sen)}</strong></li>
              ))}
            </ul>
          )}
          <p className="text-xs mod-warning-text mt-2">{t.customer.receiptCode} <span className="font-mono font-bold">{data.pending.code}</span></p>
          <p className="text-xs mod-warning-text mt-1">{t.customer.isCorrect}</p>
          <div className="grid grid-cols-2 gap-3 mt-4">
            <button onClick={() => decide("confirm")} disabled={busy}
              className="rounded-xl mod-button py-4 font-bold disabled:opacity-40">
              {t.customer.yes}
            </button>
            <button onClick={() => decide("dispute")} disabled={busy}
              className="rounded-xl mod-danger-button py-4 font-bold disabled:opacity-40">
              {t.customer.no}
            </button>
          </div>
        </section>
      )}

      {error && <p role="alert" className="mod-error-text">{error}</p>}
      {decided === "confirm" && (
        <div role="status" className="rounded-2xl mod-success border p-5 mb-6 text-center">
          <p className="font-bold mod-success-text">{t.customer.confirmed}</p>
        </div>
      )}
      {decided === "dispute" && (
        <div role="status" className="rounded-2xl mod-error border p-5 mb-6 text-center">
          <p className="font-bold mod-error-text">{t.customer.disputed}</p>
        </div>
      )}

      {!data.is_confirm_token && !decided && (
        <p className="text-xs text-muted mb-6 text-center">
          {t.customer.permanentLink}
        </p>
      )}

      <div className="balance-line"><span>{t.customer.balance}</span><strong>{senToDisplay(data.balance_sen)}</strong></div>
      <section>
        <div className="flex justify-between items-center mb-2">
          <h2 className="font-semibold">{t.customer.history}</h2>
          <button onClick={semak} disabled={checking}
            className="rounded-lg mod-button px-3 py-1.5 text-sm font-medium disabled:opacity-40">
            {checking ? t.customer.checking : t.customer.check}
          </button>
        </div>

        {issues && (
          <div role="status" className={`rounded-xl p-4 mb-3 text-sm ${issues.length === 0 ? "mod-success border mod-success-text" : "mod-error border-2 mod-error-text"}`}>
            {issues.length === 0 ? (
              t.customer.chainOk
            ) : (
              <>
                <p className="font-semibold">{fmt(t.customer.chainBad, { count: issues.length })}</p>
                <details className="mt-2">
                  <summary className="cursor-pointer">{t.customer.technical}</summary>
                  <p className="mt-1 font-mono text-xs">{issues.map((i) => `#${i.seq} ${i.problem}`).join(", ")}</p>
                </details>
              </>
            )}
          </div>
        )}

        <ul className="space-y-2">
          {data.entries.map((e) => (
            <li key={e.id} className={`rounded-xl surface border p-3 flex justify-between items-center ${issues?.some((i) => i.seq === e.seq) ? "mod-error" : ""}`}>
              <div>
                <p className="font-medium text-sm">{t.customer.types[e.type as keyof typeof t.customer.types] ?? e.type}</p>
                {e.items.length > 0 && <p className="text-xs text-muted">{e.items.map((i) => `${i.name} x${i.qty}`).join(", ")}</p>}
                <p className="text-xs text-muted">{formatDate(e.created_at, locale)}</p>
              </div>
              <div className="text-right">
                <p className={`font-bold ${e.type === "payment" || e.type === "receipt" ? "mod-success-text" : e.type === "confirm" || e.type === "dispute" ? "text-muted text-sm" : "text-[var(--text)]"}`}>
                  {e.type === "confirm" || e.type === "dispute" ? "" : senToDisplay(e.amount_sen)}
                </p>
                <p className="text-xs font-mono text-muted">{e.hash.slice(0, 8).toUpperCase()}</p>
              </div>
            </li>
          ))}
        </ul>
        {data.entries.length === 0 && <p className="text-muted text-sm mt-4">{t.customer.empty}</p>}
      </section>

      <p className="text-xs text-muted mt-8 text-center">
        {t.customer.disclaimer}
      </p>
    </ModuleShell>
  );
}
