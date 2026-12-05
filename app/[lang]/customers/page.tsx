"use client";

import { ModuleShell } from "@/app/module-shell";
import { useT } from "@/app/i18n-provider";
import { MessageLanguage, useMessageLang } from "@/app/message-language";
import { PriceInput } from "@/app/price-input";
import { Sheet } from "@/app/sheet";
import { LoadError, Tick, toast, useReveal } from "@/app/feedback";
import { waLink } from "@/lib/wa";
import { WA } from "@/lib/dictionaries/wa";
import { INTL, fmt } from "@/lib/i18n";
import { senToDisplay } from "@/lib/totals";
import { customerMatches } from "@/lib/customer-search";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";

interface Summary {
  customers: {
    id: string;
    nickname: string;
    phone_e164: string;
    // The permanent customer link: balance and history, no confirm buttons.
    view_token?: string;
    balance_sen: number;
    entry_count: number;
    unconfirmed: number;
    disputed: boolean;
    important_count?: number;
    unfinished_count?: number;
  }[];
  totals: { today: number; week: number; month: number; outstanding: number };
  my_role?: "owner" | "helper";
}

// The payment sheet (plan F3: replaces window.prompt). `done` once the receipt is sealed.
interface Paying {
  id: string;
  nickname: string;
  balance: number;
  amount: number;
  busy: boolean;
  error: string;
  // More than the balance needs a second tap: the receipt can't be undone (audit F1).
  overOk?: boolean;
  done?: { code: string; wa_link: string | null };
}

const postEntries = (body: object) =>
  fetch("/api/entries", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

export default function CustomersPage() {
  const { t, locale } = useT();
  const msgLang = useMessageLang();
  const [data, setData] = useState<Summary | null>(null);
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<"balance" | "name">("balance");
  const [error, setError] = useState("");
  const [editing, setEditing] = useState<{ id: string; nickname: string; phone: string; error: string } | null>(null);
  const [paying, setPaying] = useState<Paying | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const paidRef = useReveal<HTMLParagraphElement>(paying?.done?.code);

  const load = useCallback(() => {
    postEntries({ action: "summary" })
      .then(async (res) => {
        const json = await res.json().catch(() => ({}));
        // An error body (signed out, no shop) has no totals: never render it as data.
        if (res.ok) { setData(json); setError(""); }
        else setError(json.error ?? t.customers.loadFailed);
      })
      .catch(() => setError(t.customers.loadFailed));
  }, [t]);
  useEffect(() => {
    load();
  }, [load]);

  async function recordPayment() {
    if (!paying) return;
    if (paying.amount <= 0) {
      document.getElementById("pay-amount")?.focus();
      return setPaying({ ...paying, error: t.customers.payInvalid });
    }
    if (paying.amount > paying.balance && !paying.overOk) return setPaying({ ...paying, overOk: true });
    setPaying({ ...paying, busy: true, error: "" });
    const res = await postEntries({ action: "payment.record", customer_id: paying.id, amount_sen: paying.amount, msg_lang: msgLang.value });
    const json = await res.json().catch(() => ({}));
    // e.g. a helper: only the owner may record money received
    if (!res.ok) return setPaying({ ...paying, busy: false, error: json.error ?? t.customers.payFailed });
    setPaying({ ...paying, busy: false, done: { code: json.code, wa_link: json.wa_link ?? null } });
    toast(fmt(t.customers.paidToast, { amount: senToDisplay(paying.amount), name: paying.nickname }));
    load();
  }

  async function saveContact() {
    if (!editing) return;
    const res = await postEntries({
      action: "customer.update",
      customer_id: editing.id,
      nickname: editing.nickname,
      phone: editing.phone,
    });
    if (!res.ok) {
      const error = (await res.json().catch(() => ({}))).error ?? t.customers.saveFailed;
      return setEditing({ ...editing, error });
    }
    toast(fmt(t.customers.savedToast, { name: editing.nickname }));
    setEditing(null);
    load();
  }

  const isOwner = data?.my_role !== "helper";
  const c = t.customers;
  const shown = (data?.customers ?? [])
    .filter((x) => customerMatches(query, x))
    .sort((a, b) => (sort === "name" ? a.nickname.localeCompare(b.nickname, INTL[locale]) : b.balance_sen - a.balance_sen));

  // The customer's permanent record, in the message language, to paste into any chat.
  async function copyViewLink(customerId: string, viewToken: string) {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/${msgLang.value}/c/${viewToken}`);
      setCopiedId(customerId);
    } catch {
      // No clipboard (plain http, older WebView): "View record" still opens the link.
    }
  }

  return (
    <ModuleShell title={t.nav.customers} path="/customers">

      {data && data.customers.length > 0 && (
        <>
          <div className="balance-summary"><span>{c.outstanding}</span><strong>{senToDisplay(data.totals.outstanding)}</strong></div>
          <p className="text-sm text-muted mb-1">{c.newDebt}</p>
          <dl className="report-grid grid grid-cols-3 gap-2">
            {([[c.today, data.totals.today], [c.week, data.totals.week], [c.month, data.totals.month]] as const).map(([label, amount]) => (
              <div key={label}><dt className="text-sm text-muted">{label}</dt><dd className="font-bold">{senToDisplay(amount)}</dd></div>
            ))}
          </dl>
          <h2 className="mb-3">{c.balances}</h2>
          {data.customers.length > 1 && (
            <div className="customer-tools">
              <label className="field-label">
                {c.search}
                <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} className="w-full rounded-lg border border-[var(--border)] p-2" />
              </label>
              <label className="field-label">
                {c.sort}
                <select value={sort} onChange={(e) => setSort(e.target.value === "name" ? "name" : "balance")} className="rounded-lg border border-[var(--border)] p-2">
                  <option value="balance">{c.sortBalance}</option>
                  <option value="name">{c.sortName}</option>
                </select>
              </label>
            </div>
          )}
          {data.customers.some((x) => x.phone_e164 && x.balance_sen > 0) && <div className="mb-3"><MessageLanguage {...msgLang} /></div>}
          {shown.length === 0 && <p className="text-sm text-muted">{fmt(c.noMatch, { query: query.trim() })}</p>}
        </>
      )}

      {error && <LoadError message={error} onRetry={load} />}
      {!data && !error && (
        // Skeleton rows instead of "Memuat…" (motion 5).
        <div aria-busy="true" aria-label={t.common.loading}>
          <div className="skeleton h-24 mb-4" />
          <div className="space-y-3">{[0, 1, 2].map((i) => <div key={i} className="skeleton h-28" />)}</div>
        </div>
      )}
      {data && data.customers.length === 0 && (
        <div className="rounded-xl surface border p-5">
          <p className="font-semibold">{c.emptyTitle}</p>
          <p className="text-sm text-muted mt-1">{c.emptyBody}</p>
          <Link href="/add-debt" className="btn btn-primary mt-4">{c.firstDebt}</Link>
          <Link href="/import" className="btn btn-secondary mt-2">{t.nav.import}</Link>
        </div>
      )}

      <ul className="space-y-3">
        {shown.map((x) => (
          <li key={x.id} className="rounded-xl surface border p-4 sm:p-5">
            <div className="flex justify-between items-start gap-2">
              <div className="min-w-0">
                <div className="font-semibold flex items-center gap-2 flex-wrap">
                  {x.nickname}
                  {x.disputed && <span className="text-xs mod-error mod-error-text rounded px-1.5 py-0.5">{c.disputed}</span>}
                  {x.unconfirmed > 0 && <span className="text-xs mod-warning mod-warning-text rounded px-1.5 py-0.5">{fmt(c.unconfirmed, { count: x.unconfirmed })}</span>}
                  {(x.important_count ?? 0) > 0 && (
                    <span className="text-xs mod-warning mod-warning-text rounded px-1.5 py-0.5">{fmt(c.importantCount, { count: x.important_count ?? 0 })}</span>
                  )}
                  {(x.unfinished_count ?? 0) > 0 && (
                    <span className="text-xs surface border rounded px-1.5 py-0.5">{fmt(c.openCount, { count: x.unfinished_count ?? 0 })}</span>
                  )}
                </div>
                <div className="text-xs text-muted">
                  {fmt(c.entries, { count: x.entry_count })} · {x.phone_e164 || c.noPhone}
                </div>
              </div>
              <div className={`font-bold whitespace-nowrap ${x.balance_sen > 0 ? "text-[var(--text)]" : "mod-success-text"}`}>{senToDisplay(x.balance_sen)}</div>
            </div>
            {editing?.id === x.id && (
              <div className="mt-3 space-y-2">
                <label className="field-label">
                  {t.common.customerName}
                  <input
                    value={editing.nickname}
                    onChange={(e) => setEditing({ ...editing, nickname: e.target.value, error: "" })}
                    className="w-full rounded-lg border border-[var(--border)] p-2 text-sm"
                  />
                </label>
                <label className="field-label">
                  {c.phone}
                  <input
                    value={editing.phone}
                    onChange={(e) => setEditing({ ...editing, phone: e.target.value, error: "" })}
                    className="w-full rounded-lg border border-[var(--border)] p-2 text-sm"
                    placeholder={t.common.phonePlaceholder}
                    inputMode="tel"
                  />
                </label>
                {editing.error && <p role="alert" className="mod-error-text text-sm">{editing.error}</p>}
                <div className="grid grid-cols-2 gap-2">
                  <button onClick={saveContact} className="btn btn-primary">{t.common.save}</button>
                  <button onClick={() => setEditing(null)} className="btn btn-quiet">{t.common.cancel}</button>
                </div>
              </div>
            )}
            {/* Payment first but secondary: one primary per screen, not one per row (audit N4). One inline row on wide screens (F15). */}
            <div className="customer-actions">
              {x.balance_sen > 0 && (
                isOwner ? (
                  <button
                    onClick={() => setPaying({ id: x.id, nickname: x.nickname, balance: x.balance_sen, amount: 0, busy: false, error: "" })}
                    className="btn btn-secondary text-sm"
                  >
                    {c.recordPayment}
                  </button>
                ) : (
                  <p className="rounded-lg surface border py-2 text-xs text-muted text-center">{c.ownerOnlyPay}</p>
                )
              )}
              {x.phone_e164 && x.balance_sen > 0 && (
                <a
                  href={waLink(x.phone_e164, fmt(WA[msgLang.value].balanceNudge, { name: x.nickname, amount: senToDisplay(x.balance_sen) }))}
                  target="_blank"
                  rel="noreferrer"
                  className="btn btn-quiet text-sm"
                >
                  {c.sendReminder}
                </a>
              )}
              {x.view_token && <Link href={`/c/${x.view_token}`} className="btn btn-quiet text-sm pair">{c.viewRecord}</Link>}
              {x.view_token && (
                <button onClick={() => copyViewLink(x.id, x.view_token!)} className="btn btn-quiet text-sm pair">
                  {copiedId === x.id ? t.debt.copied : c.copyLink}
                </button>
              )}
              {isOwner && editing?.id !== x.id && (
                <button onClick={() => setEditing({ id: x.id, nickname: x.nickname, phone: x.phone_e164, error: "" })} className="btn btn-quiet text-sm pair">
                  {c.edit}
                </button>
              )}
            </div>
          </li>
        ))}
      </ul>

      <Sheet open={paying !== null} onClose={() => setPaying(null)} title={paying ? fmt(c.payTitle, { name: paying.nickname }) : ""}>
        {paying?.done ? (
          <div>
            <p ref={paidRef} tabIndex={-1} className="font-semibold mod-success-text flex items-center gap-2"><Tick />{c.paidTitle}</p>
            <p className="text-sm mt-1">
              {senToDisplay(paying.amount)} · {t.common.receiptCode} <span className="font-mono font-bold">{paying.done.code}</span>
            </p>
            {paying.done.wa_link ? (
              <a href={paying.done.wa_link} target="_blank" rel="noreferrer" className="btn btn-primary mt-4">{t.common.sendReceipt}</a>
            ) : (
              <p className="text-xs text-muted mt-3">{t.common.noPhoneReceipt}</p>
            )}
            <button onClick={() => setPaying(null)} className="btn btn-quiet mt-2">{t.common.close}</button>
          </div>
        ) : paying && (
          <div>
            <label htmlFor="pay-amount" className="field-heading">{c.payAmount}</label>
            <PriceInput
              id="pay-amount"
              autoFocus
              label={c.payAmount}
              value={paying.amount}
              onChange={(sen) => setPaying({ ...paying, amount: sen, error: "", overOk: false })}
              className="w-full p-3 text-lg"
            />
            <button type="button" className="chip mt-2" onClick={() => setPaying({ ...paying, amount: paying.balance, error: "", overOk: false })}>
              {fmt(c.payFull, { amount: senToDisplay(paying.balance) })}
            </button>
            {paying.error && <p role="alert" className="mod-error-text text-sm mt-2">{paying.error}</p>}
            {paying.amount > paying.balance && (
              <p role="alert" className="mod-warning-text text-sm mt-2">{fmt(c.payOver, { balance: senToDisplay(paying.balance) })}</p>
            )}
            <MessageLanguage {...msgLang} />
            <button onClick={recordPayment} disabled={paying.busy} className="btn btn-primary mt-4">
              {paying.busy ? c.paying : paying.overOk ? fmt(c.payOverConfirm, { amount: senToDisplay(paying.amount) }) : c.payRecord}
            </button>
            <p className="text-xs text-muted mt-2">{c.payNote}</p>
          </div>
        )}
      </Sheet>
    </ModuleShell>
  );
}
