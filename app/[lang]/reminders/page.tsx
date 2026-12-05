"use client";

import { senToDisplay } from "@/lib/totals";
import { LANGUAGE_NAME, fmt, listJoin, type Locale } from "@/lib/i18n";
import { toneCheck as checkTone, type ToneProblem } from "@/lib/pengawal";
import { useT } from "@/app/i18n-provider";
import { ModuleShell } from "@/app/module-shell";
import { QuotaNote, useQuota } from "@/app/quota-note";
import { useMessageLang } from "@/app/message-language";
import { LoadError, useReveal } from "@/app/feedback";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";

interface Customer { id: string; nickname: string; balance_sen: number; phone_e164: string }
type Tone = "lembut" | "biasa" | "tegas";
type Language = "bm" | "english" | "manglish" | "zh";

const TONES: Tone[] = ["lembut", "biasa", "tegas"];
// The same names as the message-language picker elsewhere, plus Manglish for reminders only (audit N7).
const LANGUAGES: [Language, string][] = [["bm", LANGUAGE_NAME.ms], ["english", LANGUAGE_NAME.en], ["zh", LANGUAGE_NAME.zh], ["manglish", "Manglish"]];
// Until the owner picks one, follow the message language used on the other send screens.
const FROM_MESSAGE_LANG: Record<Locale, Language> = { ms: "bm", en: "english", zh: "zh" };

export default function RemindersPage() {
  const { t, locale } = useT();
  const r = t.reminders;
  const msgLang = useMessageLang();
  const [customers, setCustomers] = useState<Customer[] | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [tone, setTone] = useState<Tone>("lembut");
  const [picked, setPicked] = useState<Language | null>(null);
  const language = picked ?? FROM_MESSAGE_LANG[msgLang.value];
  const [draft, setDraft] = useState<string | null>(null);
  const [toneCheck, setToneCheck] = useState<{ ok: boolean; problems: ToneProblem[] } | null>(null);
  const [waLink, setWaLink] = useState<string | null>(null);
  // Which text made the draft, and any quota notice: without ILMU the template ignores tone (audit F5).
  const [source, setSource] = useState("");
  const [notice, setNotice] = useState("");
  const [copied, setCopied] = useState(false);
  // Each new draft comes into view with focus (audit F4).
  const [draftId, setDraftId] = useState(0);
  const draftRef = useReveal<HTMLDivElement>(draftId);
  const boxRef = useRef<HTMLTextAreaElement>(null);

  async function copyDraft() {
    try {
      await navigator.clipboard.writeText(draft ?? "");
      setCopied(true);
    } catch {
      // No clipboard (plain http, older WebView): select the text so a long-press copies it.
      boxRef.current?.focus();
      boxRef.current?.select();
    }
  }
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [quota, setQuota] = useQuota("reminder");
  const [loadFailed, setLoadFailed] = useState(false);

  // A failed load says so, with a retry, instead of looking like nobody owes (audit N17).
  const load = useCallback(() => {
    fetch("/api/entries", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "summary" }),
    })
      .then(async (res) => {
        if (!res.ok) throw new Error();
        const d = await res.json();
        setCustomers((d.customers ?? []).filter((c: Customer) => c.balance_sen > 0));
        setLoadFailed(false);
      })
      .catch(() => setLoadFailed(true));
  }, []);
  useEffect(() => { load(); }, [load]);

  async function draftReminder() {
    if (!selected) {
      setError(r.chooseFirst);
      document.getElementById("recipient")?.focus();
      return;
    }
    setBusy(true); setError(""); setDraft(null); setToneCheck(null);
    try {
      const res = await fetch("/api/reminder", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ customer_id: selected, tone, language }),
      });
      const json = await res.json();
      setQuota(json.quota);
      if (json.draft) {
        setDraft(json.draft);
        setToneCheck(json.tone_check ?? null);
        setWaLink(json.wa_link ?? null);
        setSource(json.source ?? "");
        setNotice(json.notice ?? "");
        setCopied(false);
        setDraftId(Date.now());
      } else {
        setError(json.error ?? r.failed);
      }
    } catch {
      setError(r.failed);
    } finally {
      setBusy(false);
    }
  }

  const problemText = (p: ToneProblem) => fmt(r.problems[p.code], { name: p.name ?? "" });

  // An edited draft is checked again as it is typed, so a threat can't be added after the check.
  function onDraftChange(next: string) {
    setDraft(next);
    setCopied(false);
    const others = (customers ?? []).filter((c) => c.id !== selected).map((c) => c.nickname);
    setToneCheck(checkTone(next, others));
  }

  return (
    <ModuleShell title={t.nav.reminders} path="/reminders">
      <QuotaNote quota={quota} />

      {loadFailed && <LoadError message={t.customers.loadFailed} onRetry={load} />}
      {!customers && !loadFailed && (
        <div aria-busy="true" aria-label={t.common.loading} className="space-y-3">
          <div className="skeleton h-12" />
          <div className="skeleton h-10" />
          <div className="skeleton h-10" />
        </div>
      )}
      {customers?.length === 0 && (
        <div className="rounded-xl surface border p-5">
          <p className="font-semibold">{r.emptyTitle}</p>
          <p className="text-sm text-muted mt-1">{r.emptyBody}</p>
          <Link href="/add-debt" className="btn btn-primary mt-4">{t.nav.addDebt}</Link>
        </div>
      )}

      {customers && customers.length > 0 && (
        <>
          <label htmlFor="recipient" className="text-sm text-[var(--text)]">{r.recipient}</label>
          <select id="recipient" value={selected ?? ""} onChange={(e) => { setSelected(e.target.value); setError(""); }} className="mt-1 w-full rounded-xl border border-[var(--border)] p-3">
            <option value="">{r.choose}</option>
            {customers.map((c) => (
              <option key={c.id} value={c.id}>{fmt(r.option, { name: c.nickname, amount: senToDisplay(c.balance_sen) })}{c.phone_e164 ? "" : ` · ${t.customers.noPhone}`}</option>
            ))}
          </select>

          {/* Pick one of three: a real radio group, so arrow keys move between them (audit N6). */}
          {/* A legend's own top margin is ignored, so the fieldset carries the gap. */}
          <fieldset className="mt-[18px]">
            <legend className="field-heading">{r.tone}</legend>
            <div className="mt-1 grid grid-cols-3 gap-2">
              {TONES.map((key) => (
                <label key={key} className="choice">
                  <input type="radio" name="tone" value={key} className="sr-only" checked={tone === key} onChange={() => setTone(key)} />
                  {r.tones[key]}
                </label>
              ))}
            </div>
          </fieldset>
          <label className="msg-lang">
            {t.common.messageLanguage}
            <select className="lang-switch" value={language} onChange={(e) => setPicked(e.target.value as Language)}>
              {LANGUAGES.map(([key, label]) => <option key={key} value={key}>{label}</option>)}
            </select>
          </label>

          <button onClick={draftReminder} disabled={busy} className="btn btn-primary mt-4">
            {busy ? r.drafting : r.draft}
          </button>
        </>
      )}

      {error && <p role="alert" className="mt-3 mod-error-text text-sm">{error}</p>}

      {draft && (
        <div ref={draftRef} tabIndex={-1} className="mt-6 rounded-xl surface border p-4 unfold">
          <div className="flex justify-between items-center gap-2 mb-2">
            <span className="text-sm text-muted">{r.preview}</span>
            {source === "local" && <span className="text-xs hoverable rounded px-1.5 py-0.5">{r.sourceLocal}</span>}
            {source === "ilmu" && <span className="text-xs mod-success mod-link rounded px-1.5 py-0.5">{r.sourceIlmu}</span>}
          </div>
          {notice && <p className="text-xs mod-warning-text mb-2">{notice}</p>}
          <textarea ref={boxRef} aria-label={r.preview} value={draft} onChange={(e) => onDraftChange(e.target.value)} rows={5} className="w-full rounded-lg border border-[var(--border)] p-3 text-sm" />
          {toneCheck && !toneCheck.ok && (
            <p className="mt-2 text-xs mod-error-text">
              {fmt(r.checkFirst, { problems: listJoin(toneCheck.problems.map(problemText), locale) })}
              <span className="block">{r.editFirst}</span>
            </p>
          )}
          {toneCheck?.ok && <p className="mt-2 text-xs mod-success-text">{r.checkOk}</p>}
          {waLink && toneCheck && !toneCheck.ok ? (
            <button disabled className="btn btn-primary mt-3">{r.openWa}</button>
          ) : waLink ? (
            <a href={waLink.split("?")[0] + "?text=" + encodeURIComponent(draft)} target="_blank" rel="noreferrer" className="btn btn-primary mt-3">
              {r.openWa}
            </a>
          ) : (
            // No number: never a dead end (audit F2). Copy the text, or go add the number.
            <div className="mt-3">
              <button onClick={copyDraft} className="btn btn-primary">
                {copied ? r.copied : r.copy}
              </button>
              <p className="text-xs text-muted mt-2">{r.noPhone} <Link href="/customers" className="mod-link underline">{r.addPhone}</Link></p>
            </div>
          )}
        </div>
      )}
    </ModuleShell>
  );
}
