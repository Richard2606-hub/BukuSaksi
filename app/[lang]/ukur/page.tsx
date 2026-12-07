"use client";

import { fmt, formatDate, formatTime } from "@/lib/i18n";
import { senToDisplay } from "@/lib/totals";
import { useT } from "@/app/i18n-provider";
import { ModuleShell } from "@/app/module-shell";
import { useEffect, useState } from "react";
import type { Quota, QuotaBucket } from "@/lib/limits";

interface Ukur {
  counts: Record<string, number>;
  dispute_rate: number | null;
  customer_count: number;
  ilmu_configured: boolean;
  quotas?: Record<QuotaBucket, Quota>;
  reading?: { correct: number; total: number; rate: number | null; pages: number };
  after_reminders?: { reminders: number; paid: number; waiting: number; window_days: number };
  recent: { kind: string; detail: string; created_at: string; name?: string; amount_sen?: number }[];
}

// "Ali · RM8.50" for entries; a new customer's name; nothing for the rest (internal codes).
function eventDetail(ev: Ukur["recent"][number]): string {
  if (ev.kind === "customer_created" || ev.kind === "import_accuracy") return ev.detail;
  return [ev.name, ev.amount_sen ? senToDisplay(ev.amount_sen) : ""].filter(Boolean).join(" · ");
}

const isToday = (iso: string) => new Date(iso).toDateString() === new Date().toDateString();

export default function UkurPage() {
  const { t, locale } = useT();
  const u = t.ukur;
  const [data, setData] = useState<Ukur | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    fetch("/api/ukur")
      .then(async (r) => {
        const json = await r.json().catch(() => ({}));
        // An error body has no counts: never render it as data.
        if (r.ok) setData(json);
        else setError(json.error ?? u.loadFailed);
      })
      .catch(() => setError(u.loadFailed));
  }, [u.loadFailed]);

  const tiles: [string, number | string, string?][] = data ? [
    [t.nav.customers, data.customer_count],
    [u.confirmed, data.counts["entry_confirm"] ?? 0, "mod-success-text"],
    [u.disputes, data.counts["entry_dispute"] ?? 0, "mod-error-text"],
    [u.disputeRate, data.dispute_rate == null ? "—" : `${(data.dispute_rate * 100).toFixed(0)}%`],
    [u.debts, data.counts["entry_debt"] ?? 0],
    [u.reminders, data.counts["reminder_drafted"] ?? 0],
    // M9: what the proposal promised to report, as measured (no target).
    [u.readingAccuracy, data.reading?.rate == null ? "—" : `${(data.reading.rate * 100).toFixed(0)}%`],
    [fmt(u.paidAfterReminder, { days: data.after_reminders?.window_days ?? 7 }),
      data.after_reminders?.reminders ? fmt(u.ofCount, { count: data.after_reminders.paid, total: data.after_reminders.reminders }) : "—"],
  ] : [];

  return (
    <ModuleShell title={t.nav.ukur} path="/ukur">
      {error && <p role="alert" className="mod-error-text">{error}</p>}
      {!data && !error && (
        <div aria-busy="true" aria-label={t.common.loading} className="grid grid-cols-2 sm:grid-cols-3 gap-2">
          {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => <div key={i} className="skeleton h-16" />)}
        </div>
      )}
      {data && (
        <>
          <div className="report-grid grid grid-cols-2 sm:grid-cols-3 gap-2 text-center">
            {tiles.map(([label, value, tone]) => (
              <div key={label} className="rounded-xl surface border p-3">
                <div className="text-xs text-muted">{label}</div>
                <div className={`font-bold ${tone ?? ""}`}>{value}</div>
              </div>
            ))}
          </div>
          {data.reading && data.reading.total > 0 && (
            <p className="mt-3 text-xs text-muted">
              {fmt(u.readingNote, { correct: data.reading.correct, total: data.reading.total, pages: data.reading.pages })}
            </p>
          )}
          {data.after_reminders && data.after_reminders.waiting > 0 && (
            <p className="mt-1 text-xs text-muted">{fmt(u.remindersWaiting, { count: data.after_reminders.waiting })}</p>
          )}
          <p className="mt-4 text-xs text-muted">{data.ilmu_configured ? u.ilmuOn : u.ilmuOff}</p>
          {data.quotas && (
            <>
              <h2 className="mt-6 font-semibold">{u.limitsTitle}</h2>
              <p className="text-xs text-muted">{u.limitsNote}</p>
              <ul className="mt-2 space-y-2">
                {(Object.values(data.quotas) as Quota[]).map((q) => (
                  <li key={q.bucket} className={`rounded-xl border p-3 ${q.exhausted || q.low ? "mod-warning" : "surface"}`}>
                    <div className="flex justify-between text-sm">
                      <span>{u.quotaLabels[q.bucket]}</span>
                      <span className={q.exhausted || q.low ? "font-semibold mod-warning-text" : "font-semibold"}>
                        {q.used}/{q.limit}{q.exhausted ? ` · ${u.out}` : q.low ? ` · ${fmt(u.left, { count: q.remaining })}` : ""}
                      </span>
                    </div>
                    <div className="mt-2 h-1.5 rounded-full bg-[var(--border)] overflow-hidden" aria-hidden="true">
                      <div className="h-full bg-[var(--accent)]" style={{ width: `${Math.min(100, (q.used / Math.max(1, q.limit)) * 100)}%` }} />
                    </div>
                  </li>
                ))}
              </ul>
            </>
          )}
          <h2 className="mt-6 font-semibold">{u.recent}</h2>
          {data.recent.length === 0 && <p className="mt-2 text-sm text-muted">{u.noEvents}</p>}
          <ul className="mt-2 text-xs text-[var(--text)] space-y-1">
            {data.recent.map((ev, i) => {
              const detail = eventDetail(ev);
              return (
                <li key={i} className="flex justify-between gap-3 border-b border-[var(--border)] py-1">
                  <span>{u.events[ev.kind as keyof typeof u.events] ?? ev.kind}{detail ? `: ${detail}` : ""}</span>
                  {/* Today: the time is enough. Older: the date too (audit N8). */}
                  <span className="text-muted whitespace-nowrap">
                    {isToday(ev.created_at) ? "" : `${formatDate(ev.created_at, locale)}, `}{formatTime(ev.created_at, locale)}
                  </span>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </ModuleShell>
  );
}
