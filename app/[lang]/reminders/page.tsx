"use client";

import { senToDisplay } from "@/lib/totals";
import { fmt, type Locale } from "@/lib/i18n";
import type { ToneProblem } from "@/lib/pengawal";
import { useT } from "@/app/i18n-provider";
import { ModuleShell } from "@/app/module-shell";
import { QuotaNote, useQuota } from "@/app/quota-note";
import { useMessageLang } from "@/app/message-language";
import { useReveal } from "@/app/feedback";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";

interface Customer { id: string; nickname: string; balance_sen: number; phone_e164: string }
type Tone = "lembut" | "biasa" | "tegas";
type Language = "bm" | "english" | "manglish" | "zh";

const TONES: Tone[] = ["lembut", "biasa", "tegas"];
// Each language is named in itself, so the labels don't change with the screen language.
const LANGUAGES: [Language, string][] = [["bm", "BM"], ["english", "English"], ["manglish", "Manglish"], ["zh", "中文"]];
// Until the owner picks one, follow the message language used on the other send screens.
const FROM_MESSAGE_LANG: Record<Locale, Language> = { ms: "bm", en: "english", zh: "zh" };

export default function RemindersPage() {
  const { t } = useT();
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

  useEffect(() => {
    fetch("/api/entries", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "summary" }),
    })
      .then((res) => res.json())
      .then((d) => setCustomers((d.customers ?? []).filter((c: Customer) => c.balance_sen > 0)))
      .catch(() => setError(r.loadFailed));
  }, [r.loadFailed]);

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

  return (
    <ModuleShell title={t.nav.reminders} path="/reminders">
      <QuotaNote quota={quota} />

      {!customers && !error && (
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
              <option key={c.id} value={c.id}>{c.nickname}: {senToDisplay(c.balance_sen)}{c.phone_e164 ? "" : ` · ${t.customers.noPhone}`}</option>
            ))}
          </select>

          <p id="tone-label" className="field-heading">{r.tone}</p>
          <div role="group" aria-labelledby="tone-label" className="mt-3 grid grid-cols-3 gap-2">
            {TONES.map((key) => (
              <button key={key} aria-pressed={tone === key} onClick={() => setTone(key)}
                className={`rounded-xl py-2 text-sm font-medium ${tone === key ? "mod-button" : "surface border"}`}>
                {r.tones[key]}
              </button>
            ))}
          </div>
          <p id="language-label" className="field-heading">{t.common.messageLanguage}</p>
          <div role="group" aria-labelledby="language-label" className="mt-2 grid grid-cols-4 gap-2">
            {LANGUAGES.map(([key, label]) => (
              <button key={key} aria-pressed={language === key} onClick={() => setPicked(key)}
                className={`rounded-xl py-2 text-sm font-medium ${language === key ? "mod-button" : "surface border"}`}>
                {label}
              </button>
            ))}
          </div>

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
          <textarea ref={boxRef} aria-label={r.preview} value={draft} onChange={(e) => { setDraft(e.target.value); setToneCheck(null); }} rows={5} className="w-full rounded-lg border border-[var(--border)] p-3 text-sm" />
          {toneCheck && !toneCheck.ok && (
            <p className="mt-2 text-xs mod-error-text">
              {fmt(r.checkFirst, { problems: toneCheck.problems.map(problemText).join(", ") })}
            </p>
          )}
          {toneCheck?.ok && <p className="mt-2 text-xs mod-success-text">{r.checkOk}</p>}
          {waLink ? (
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
