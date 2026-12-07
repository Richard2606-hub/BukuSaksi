"use client";

import Link from "next/link";
import { fmt, formatDate, itemsLine } from "@/lib/i18n";
import { useT } from "@/app/i18n-provider";
import { senToDisplay } from "@/lib/totals";
import { ModuleShell } from "@/app/module-shell";
import { useCallback, useEffect, useState } from "react";
import { verifyChain, receiptCode, ChainIssue, ChainEntry } from "@/lib/chain";
import { Tick, useReveal } from "@/app/feedback";

interface PageData {
  shop_name: string;
  duitnow_qr_path?: string | null;
  customer: { nickname: string };
  view_token: string | null; // null when opened from a confirm link
  is_confirm_token: boolean;
  balance_sen: number;
  entries: ChainEntry[];
  pending: { id: string; type?: string; amount_sen: number; items: { name: string; qty: number; price_sen: number }[]; code: string } | null;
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
  // "Tak betul" can't be taken back, so it asks once more (audit F7).
  const [askDispute, setAskDispute] = useState(false);
  // Focus the result after a decision, so it is seen and read out (audit F8).
  const resultRef = useReveal<HTMLDivElement>(decided);

  const load = useCallback(async (tok: string) => {
    const res = await fetch(`/api/confirm?token=${encodeURIComponent(tok)}`);
    if (!res.ok) {
      setError(res.status === 410 ? t.errors.linkExpired : t.errors.linkInvalid);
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
      setError(json.error ?? t.common.errorRetry);
    }
  }

  if (error && !data) {
    return (
      <ModuleShell title={t.customer.title} customer>
        <p role="alert" className="mod-error-text font-medium">{error}</p>
      </ModuleShell>
    );
  }
  if (!data) {
    // Skeleton instead of "Memuat…" (motion 5): the receipt card, balance line and history rows.
    return (
      <ModuleShell title={t.customer.title} customer>
        <div aria-busy="true" aria-label={t.common.loading} className="space-y-3">
          <div className="skeleton h-56" />
          <div className="skeleton h-12" />
          <div className="skeleton h-16" />
          <div className="skeleton h-16" />
        </div>
      </ModuleShell>
    );
  }

  const pendingEntry = data.entries.find(entry => entry.id === data.pending?.id);

  return (
    <ModuleShell title={data.shop_name} customer>
      <p className="text-muted mb-4">{fmt(t.customer.recordOf, { name: data.customer.nickname })}</p>
      {data.pending && data.is_confirm_token && !decided && (
        <section className="receipt">
          {pendingEntry && <p className="text-sm text-muted mb-3">{formatDate(pendingEntry.created_at, locale)}</p>}
          <p className="text-sm mod-warning-text font-medium mb-2">{t.customer.reviewEntry}</p>
          <p className="receipt-amount">
            {data.pending.type === "correction" && data.pending.amount_sen < 0
              ? senToDisplay(0)
              : senToDisplay(data.pending.amount_sen)}
          </p>
          {data.pending.type === "correction" && data.pending.amount_sen < 0 && (
            <p className="text-xs mod-warning-text mt-1">{t.customer.cancelNotice}</p>
          )}
          {data.pending.items.length > 0 && (
            <ul className="text-sm mod-warning-text mt-2">
              {data.pending.items.map((i, idx) => (
                <li key={idx}><span>{i.qty} × {i.name}</span><strong>{i.price_sen > 0 ? senToDisplay(i.qty * i.price_sen) : "—"}</strong></li>
              ))}
            </ul>
          )}
          <p className="text-xs mod-warning-text mt-2">{t.common.receiptCode} <span className="font-mono font-bold">{data.pending.code}</span></p>
          <p className="text-xs mod-warning-text mt-1">{t.customer.isCorrect}</p>
          {askDispute ? (
            <div className="mt-4">
              <p className="text-sm font-medium">{t.customer.disputeAsk}</p>
              <div className="grid grid-cols-2 gap-3 mt-3">
                <button onClick={() => decide("dispute")} disabled={busy} className="btn btn-danger">{t.customer.disputeYes}</button>
                <button onClick={() => setAskDispute(false)} disabled={busy} className="btn btn-secondary">{t.common.cancel}</button>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3 mt-4">
              <button onClick={() => decide("confirm")} disabled={busy} className="btn btn-primary">{t.customer.yes}</button>
              <button onClick={() => setAskDispute(true)} disabled={busy} className="btn btn-danger">{t.customer.no}</button>
            </div>
          )}
        </section>
      )}

      {error && <p role="alert" className="mod-error-text">{error}</p>}
      {decided === "confirm" && (
        <div ref={resultRef} tabIndex={-1} role="status" className="rounded-2xl mod-success border p-5 mb-6">
          <p className="font-bold mod-success-text flex items-center justify-center gap-2"><Tick />{t.customer.confirmed}</p>
        </div>
      )}
      {decided === "dispute" && (
        <div ref={resultRef} tabIndex={-1} role="status" className="rounded-2xl mod-error border p-5 mb-6 text-center">
          <p className="font-bold mod-error-text">{t.customer.disputed}</p>
        </div>
      )}

      {!data.is_confirm_token && !decided && (
        <p className="text-xs text-muted mb-6 text-center">
          {t.customer.permanentLink}
        </p>
      )}

      <div className="balance-line"><span>{t.customer.balance}</span><strong>{senToDisplay(data.balance_sen)}</strong></div>
      {data.duitnow_qr_path && data.balance_sen > 0 && (
        <div className="mb-6 rounded-xl surface border p-4 text-center">
          <p className="text-xs text-muted mb-2">{fmt(t.customer.qrHeading, { shop: data.shop_name })}</p>
          {/* eslint-disable-next-line @next/next/no-img-element -- shop-uploaded data-URL QR */}
          <img src={data.duitnow_qr_path} alt={t.account.qrAlt} className="w-40 h-40 mx-auto object-contain rounded-lg bg-white p-1 border border-[var(--border)]" />
        </div>
      )}
      <section>
        <div className="flex justify-between items-center mb-2">
          <h2 className="font-semibold">{t.customer.history}</h2>
          <button onClick={semak} disabled={checking} className="btn btn-secondary btn-inline text-sm">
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
                  <summary className="cursor-pointer">{t.common.technical}</summary>
                  <p className="mt-1 font-mono text-xs">{issues.map((i) => `#${i.seq} ${i.problem}`).join(", ")}</p>
                </details>
              </>
            )}
          </div>
        )}

        {/* One legend instead of "Kod resit:" on every row (audit §5.1, smaller stutters). */}
        {data.entries.some((e) => e.type !== "confirm" && e.type !== "dispute") && (
          <p className="text-xs text-muted mb-2">{t.customer.codeLegend}</p>
        )}
        <ul className="space-y-2">
          {data.entries.map((e) => (
            <li key={e.id} className={`rounded-xl surface border p-3 flex justify-between items-center ${issues?.some((i) => i.seq === e.seq) ? "mod-error" : ""}`}>
              <div>
                <p className="font-medium text-sm">{t.customer.types[e.type as keyof typeof t.customer.types] ?? e.type}</p>
                {e.items.length > 0 && <p className="text-xs text-muted">{itemsLine(e.items, locale)}</p>}
                <p className="text-xs text-muted">{formatDate(e.created_at, locale)}</p>
                {/* The receipt code from the WhatsApp message; confirmations carry no money, so no code. */}
                {e.type !== "confirm" && e.type !== "dispute" && (
                  <p className="text-xs text-muted font-mono">{receiptCode(e.hash)}</p>
                )}
              </div>
              <p className={`font-bold whitespace-nowrap ${e.type === "payment" || e.type === "receipt" ? "mod-success-text" : "text-[var(--text)]"}`}>
                {e.type === "confirm" || e.type === "dispute" ? "" : senToDisplay(e.amount_sen)}
              </p>
            </li>
          ))}
        </ul>
        {data.entries.length === 0 && <p className="text-muted text-sm mt-4">{t.customer.empty}</p>}
      </section>

      <p className="text-xs text-muted mt-8 text-center">
        {t.customer.disclaimer}
      </p>
      {/* Customers are the people most of the data is about: the notice is one tap away. */}
      <p className="text-xs mt-2 text-center">
        <Link href="/privacy" className="mod-link underline">{t.customer.privacyLink}</Link>
      </p>
    </ModuleShell>
  );
}
