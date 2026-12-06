"use client";

import { senToDisplay } from "@/lib/totals";
import { fmt, itemsLine } from "@/lib/i18n";
import { ModuleShell } from "@/app/module-shell";
import { useT } from "@/app/i18n-provider";
import { HomeIcon } from "@/app/home-icons";
import { ItemRows, itemsProblem, type Item } from "@/app/item-rows";
import { MessageLanguage, useMessageLang } from "@/app/message-language";
import { LoadError, Tick, toast, useReveal } from "@/app/feedback";
import { QuotaNote, useQuota } from "@/app/quota-note";
import { useSessionDraft } from "@/app/draft";
import { useCallback, useEffect, useMemo, useState } from "react";
import { LIMITS } from "@/lib/input-limits";

interface Parsed {
  customer: string;
  items: Item[];
  note?: string;
}

interface Debt {
  id: string;
  customer_nickname: string;
  amount_sen: number;
  items: Item[];
  created_at: string;
  code: string;
  important: boolean;
  finished: boolean;
}

type FilterMode = "all" | "important" | "unfinished" | "finished";

const postEntries = (body: object) =>
  fetch("/api/entries", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

export default function AddDebtPage() {
  const { t, locale } = useT();
  const msgLang = useMessageLang();
  const [line, setLine] = useState("");
  const [parsed, setParsed] = useState<Parsed | null>(null);
  // A new debt is never "finished" (plan F5), so only Penting is asked.
  const [important, setImportant] = useState(false);
  const [source, setSource] = useState("");
  const [quota, setQuota] = useQuota("line");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [phone, setPhone] = useState("");
  const [copied, setCopied] = useState(false);
  const [done, setDone] = useState<{ id: string; wa_link: string | null; confirm_url: string; view_url: string; code: string; amount: number; important: boolean } | null>(null);
  const [debts, setDebts] = useState<Debt[]>([]);
  const [listFailed, setListFailed] = useState(false);
  const [filter, setFilter] = useState<FilterMode>("all");
  const doneRef = useReveal<HTMLDivElement>(done?.id);

  // An unsaved line or review card survives leaving the page (audit N15).
  const draft = useMemo(
    () => (line.trim() || parsed ? { line, parsed, phone, important, source } : null),
    [line, parsed, phone, important, source]
  );
  useSessionDraft("bs-draft-debt", draft, (d) => {
    setLine(d.line ?? "");
    setParsed(Array.isArray(d.parsed?.items) ? d.parsed : null);
    setPhone(d.phone ?? "");
    setImportant(Boolean(d.important));
    setSource(d.source ?? "");
  });

  // A failed load says so, with a retry, instead of looking like no debts (audit N17).
  const refreshDebts = useCallback(() => {
    postEntries({ action: "debt.list" })
      .then(async (res) => {
        if (!res.ok) throw new Error();
        setDebts((await res.json()).debts ?? []);
        setListFailed(false);
      })
      .catch(() => setListFailed(true));
  }, []);
  useEffect(() => { refreshDebts(); }, [refreshDebts]);

  async function parse() {
    if (!line.trim()) {
      setError(t.debt.lineEmpty);
      document.getElementById("debt-line")?.focus();
      return;
    }
    setBusy(true); setError(""); setParsed(null); setDone(null); setImportant(false);
    try {
      const res = await fetch("/api/parse", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ line, mode: "debt" }),
      });
      const json = await res.json();
      setQuota(json.quota);
      if (!res.ok) throw new Error(json.error ?? t.common.errorRetry);
      setParsed(json);
      setSource(json.source ?? "");
    } catch (e) {
      setError(e instanceof Error ? e.message : t.common.errorRetry);
    } finally {
      setBusy(false);
    }
  }

  async function save() {
    if (!parsed) return;
    if (!parsed.customer.trim()) {
      setError(t.common.needCustomer);
      document.getElementById("debt-customer")?.focus();
      return;
    }
    const items = parsed.items.filter((i) => i.name.trim());
    const problem = itemsProblem(items, t);
    if (problem) return setError(problem);
    setBusy(true); setError("");
    const res = await postEntries({
      action: "debt.create",
      customer_nickname: parsed.customer,
      customer_phone: phone,
      items,
      note: parsed.note ?? "",
      important,
      msg_lang: msgLang.value,
    });
    const json = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) return setError(json.error ?? t.debt.saveFailed);
    // The server's total: rows without a name were left out.
    const amount: number = json.entry?.amount_sen ?? 0;
    setDone({
      id: json.entry?.id ?? String(Date.now()),
      wa_link: json.wa_link ?? null,
      confirm_url: json.confirm_url,
      view_url: json.view_url ?? "",
      code: json.code,
      amount,
      important: Boolean(json.flags?.important),
    });
    toast(fmt(t.debt.toast, { name: parsed.customer, amount: senToDisplay(amount) }));
    setParsed(null); setLine(""); setPhone(""); setCopied(false); setImportant(false);
    refreshDebts();
  }

  async function copyLink() {
    if (!done) return;
    try {
      await navigator.clipboard.writeText(done.confirm_url);
      setCopied(true);
    } catch {
      // Clipboard unavailable (e.g. HTTP): the link is shown below to select by hand.
    }
  }

  async function toggleFlag(id: string, field: "important" | "finished", value: boolean) {
    setDebts((prev) => prev.map((d) => (d.id === id ? { ...d, [field]: value } : d)));
    const res = await postEntries({ action: "entry.set_flags", entry_id: id, [field]: value });
    if (!res.ok) refreshDebts();
  }

  const total = parsed?.items.reduce((sum, i) => sum + i.qty * i.price_sen, 0) ?? 0;
  const count = {
    all: debts.length,
    important: debts.filter((d) => d.important).length,
    unfinished: debts.filter((d) => !d.finished).length,
    finished: debts.filter((d) => d.finished).length,
  };
  const filteredDebts = debts.filter((d) =>
    filter === "important" ? d.important : filter === "unfinished" ? !d.finished : filter === "finished" ? d.finished : true
  );
  const errorLine = error && <p role="alert" className="mt-3 mod-error-text text-sm">{error}</p>;

  return (
    <ModuleShell title={t.nav.addDebt} path="/add-debt">
      <label htmlFor="debt-line" className="text-sm text-[var(--text)]">{t.debt.lineLabel}</label>
      <textarea
        id="debt-line"
        value={line}
        onChange={(e) => { setLine(e.target.value); if (!parsed) setError(""); }}
        rows={2}
        maxLength={LIMITS.parseLine}
        placeholder={t.debt.linePlaceholder}
        className="mt-1 w-full rounded-xl border border-[var(--border)] p-3 text-lg"
      />
      {debts.length === 0 && !parsed && !done && <p className="text-xs text-muted mt-1">{t.debt.lineHint}</p>}
      <QuotaNote quota={quota} />
      <button onClick={parse} disabled={busy} className="btn btn-primary mt-3">
        {busy && !parsed ? t.debt.reading : t.debt.read}
      </button>
      {!parsed && errorLine}

      {parsed && (
        <div className="unfold mt-6 rounded-xl surface border p-4">
          <div className="flex justify-between items-center gap-2 mb-2">
            <span className="text-sm text-muted">{t.debt.review}</span>
            {source === "local" && <span className="text-xs hoverable rounded px-1.5 py-0.5">{t.debt.sourceLocal}</span>}
            {source === "ilmu" && <span className="text-xs mod-success mod-link rounded px-1.5 py-0.5">{t.debt.sourceIlmu}</span>}
          </div>
          <label htmlFor="debt-customer" className="block text-xs text-muted mb-1">{t.common.customerName}</label>
          <input
            id="debt-customer"
            value={parsed.customer}
            maxLength={LIMITS.nickname}
            onChange={(e) => setParsed({ ...parsed, customer: e.target.value })}
            className="w-full rounded-lg border border-[var(--border)] p-2 font-semibold"
          />
          <label htmlFor="debt-phone" className="block text-xs text-muted mt-3 mb-1">{t.common.phoneOptional}</label>
          <input
            id="debt-phone"
            value={phone}
            maxLength={LIMITS.phone}
            onChange={(e) => setPhone(e.target.value)}
            className="w-full rounded-lg border border-[var(--border)] p-2 text-sm"
            placeholder={t.common.phonePlaceholder}
            inputMode="tel"
            autoComplete="off"
          />
          <ItemRows items={parsed.items} onChange={(items) => setParsed({ ...parsed, items })} />

          <div className="mt-3 flex justify-between items-center gap-3">
            {/* A form value saved with the debt, so a checkbox, not a toggle button (audit N6). */}
            <label className="star">
              <input type="checkbox" className="sr-only" checked={important} onChange={(e) => setImportant(e.target.checked)} />
              <HomeIcon name="star" />{t.common.important}
            </label>
            <p className="font-bold">{t.common.total} {senToDisplay(total)}</p>
          </div>
          <MessageLanguage {...msgLang} />
          <button onClick={save} disabled={busy} className="btn btn-primary mt-4">
            {busy ? t.common.saving : t.debt.saveSend}
          </button>
          {errorLine}
        </div>
      )}

      {done && (
        <div ref={doneRef} tabIndex={-1} className="mt-6 rounded-xl mod-success border p-4">
          <div className="flex items-center gap-2 flex-wrap mod-success-text">
            <Tick />
            <p className="font-semibold">{t.debt.recorded}</p>
            {done.important && <span className="text-xs mod-warning mod-warning-text rounded px-1.5 py-0.5">{t.common.important}</span>}
          </div>
          <p className="text-sm mod-success-text mt-1">
            {t.common.total} {senToDisplay(done.amount)} · {t.common.receiptCode} <span className="font-mono font-bold">{done.code}</span>
          </p>
          {done.wa_link ? (
            <a href={done.wa_link} target="_blank" rel="noreferrer" className="btn btn-primary mt-3">{t.common.sendWa}</a>
          ) : (
            <div className="mt-3">
              <button onClick={copyLink} className="btn btn-primary">{copied ? t.debt.copied : t.debt.copyLink}</button>
              <p className="text-xs text-muted mt-2 text-center">{t.debt.noPhone}</p>
            </div>
          )}
          <p className="text-xs text-muted mt-2 break-all">{t.debt.confirmLink} {done.confirm_url}</p>
          {done.view_url && <p className="text-xs text-muted mt-1 break-all">{t.debt.viewLink} {done.view_url}</p>}
        </div>
      )}

      {debts.length > 0 && (
        // Collapsed by default (Pelanggan already shows balances); opens to show a debt just saved.
        <details className="debt-list mt-8" open={done ? true : undefined}>
          <summary><h2 className="text-base font-bold">{fmt(t.debt.recent, { count: debts.length })}</h2></summary>
          <div className="flex flex-wrap gap-1.5 my-3">
            {(
              [
                ["all", t.debt.filterAll],
                ["important", t.debt.filterImportant],
                ["unfinished", t.debt.filterOpen],
                ["finished", t.debt.filterDone],
              ] as const
            ).map(([key, label]) => (
              <button key={key} type="button" className="chip" aria-pressed={filter === key} onClick={() => setFilter(key)}>
                {fmt(label, { count: count[key] })}
              </button>
            ))}
          </div>

          <ul className="space-y-3">
            {filteredDebts.map((d) => (
              <li key={d.id} className={`rounded-xl surface border p-4 ${d.id === done?.id ? "row-new" : ""}`}>
                <div className="flex justify-between items-start gap-2">
                  <div className="min-w-0">
                    <p className="font-semibold">{d.customer_nickname}</p>
                    <p className="text-xs text-muted mt-0.5">
                      {itemsLine(d.items, locale)} · <span className="font-mono">{d.code}</span>
                    </p>
                  </div>
                  <div className="font-bold whitespace-nowrap">{senToDisplay(d.amount_sen)}</div>
                </div>
                <div className="mt-2 flex items-center justify-between gap-2">
                  <button
                    type="button" className="star" aria-pressed={d.important} aria-label={t.common.important} data-tip={t.common.important}
                    onClick={() => toggleFlag(d.id, "important", !d.important)}
                  >
                    <HomeIcon name="star" />
                  </button>
                  <button type="button" className="chip" aria-pressed={d.finished} onClick={() => toggleFlag(d.id, "finished", !d.finished)}>
                    {d.finished ? t.debt.isDone : t.debt.markDone}
                  </button>
                </div>
              </li>
            ))}
          </ul>
          {filteredDebts.length === 0 && (
            <div className="text-center py-4">
              <p className="text-sm text-muted">{t.debt.emptyFilter}</p>
              <button type="button" className="chip mt-2" onClick={() => setFilter("all")}>{t.debt.showAll}</button>
            </div>
          )}
        </details>
      )}
      {listFailed && <div className="mt-8"><LoadError message={t.debt.loadFailed} onRetry={refreshDebts} /></div>}
    </ModuleShell>
  );
}
