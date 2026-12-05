"use client";

import { formatTime } from "@/lib/i18n";
import { useT } from "@/app/i18n-provider";
import { ModuleShell } from "@/app/module-shell";
import { useEffect, useState } from "react";
import type { Quota, QuotaBucket } from "@/lib/limits";

const QUOTA_LABEL: Record<QuotaBucket, string> = {
  photo: "Bacaan foto",
  line: "Catatan satu baris",
  reminder: "Draf peringatan",
};

// Plain names for the usage log; unknown kinds fall back to the raw name.
const EVENT_LABEL: Record<string, string> = {
  shop_created: "Kedai dibuka",
  helper_added: "Pembantu ditambah",
  helper_removed: "Pembantu dibuang",
  customer_created: "Pelanggan baharu",
  entry_opening: "Baki awal diimport",
  entry_debt: "Hutang dicatat",
  entry_payment: "Bayaran direkod",
  entry_receipt: "Resit dikeluarkan",
  entry_confirm: "Pelanggan sahkan",
  entry_dispute: "Pelanggan kata tak betul",
  entry_correction: "Pembetulan",
  reminder_drafted: "Peringatan didraf",
  ilmu_photo: "ILMU baca foto",
  ilmu_line: "ILMU baca baris",
  ilmu_reminder: "ILMU draf peringatan",
};

interface Ukur {
  counts: Record<string, number>;
  dispute_rate: number | null;
  customer_count: number;
  ilmu_configured: boolean;
  quotas?: Record<QuotaBucket, Quota>;
  recent: { kind: string; detail: string; created_at: string }[];
}

export default function UkurPage() {
  const { locale } = useT();
  const [data, setData] = useState<Ukur | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    fetch("/api/ukur")
      .then(async (r) => {
        const json = await r.json().catch(() => ({}));
        // An error body has no counts: never render it as data.
        if (r.ok) setData(json);
        else setError(json.error ?? "Gagal memuat.");
      })
      .catch(() => setError("Gagal memuat."));
  }, []);

  return (
    <ModuleShell title="Ukur" path="/ukur">
      {error && <p className="mod-error-text">{error}</p>}
      {!data && !error && <p className="text-muted">Memuat…</p>}
      {data && (
        <>
          <div className="report-grid grid grid-cols-2 sm:grid-cols-3 gap-2 text-center">
            <div className="rounded-xl surface border p-3">
              <div className="text-xs text-muted">Pelanggan</div>
              <div className="font-bold">{data.customer_count}</div>
            </div>
            <div className="rounded-xl surface border p-3">
              <div className="text-xs text-muted">Disahkan (Ya, betul)</div>
              <div className="font-bold mod-success-text">{data.counts["entry_confirm"] ?? 0}</div>
            </div>
            <div className="rounded-xl surface border p-3">
              <div className="text-xs text-muted">Pertikaian</div>
              <div className="font-bold mod-error-text">{data.counts["entry_dispute"] ?? 0}</div>
            </div>
            <div className="rounded-xl surface border p-3">
              <div className="text-xs text-muted">Kadar pertikaian</div>
              <div className="font-bold">{data.dispute_rate == null ? "—" : `${(data.dispute_rate * 100).toFixed(0)}%`}</div>
            </div>
            <div className="rounded-xl surface border p-3">
              <div className="text-xs text-muted">Hutang dicatat</div>
              <div className="font-bold">{data.counts["entry_debt"] ?? 0}</div>
            </div>
            <div className="rounded-xl surface border p-3">
              <div className="text-xs text-muted">Peringatan didraf</div>
              <div className="font-bold">{data.counts["reminder_drafted"] ?? 0}</div>
            </div>
          </div>
          <p className="mt-4 text-xs text-muted">
            ILMU API: {data.ilmu_configured ? "dikonfigurasi" : "belum — set ILMU_API_KEY dalam .env.local"}
          </p>
          {data.quotas && (
            <>
              <h2 className="mt-6 font-semibold">Had ILMU hari ini</h2>
              <p className="text-xs text-muted">Dikongsi oleh pemilik dan pembantu. Diset semula pada 12 tengah malam.</p>
              <ul className="mt-2 space-y-2">
                {(Object.values(data.quotas) as Quota[]).map((q) => (
                  <li key={q.bucket} className={`rounded-xl border p-3 ${q.exhausted || q.low ? "mod-warning" : "surface"}`}>
                    <div className="flex justify-between text-sm">
                      <span>{QUOTA_LABEL[q.bucket]}</span>
                      <span className={q.exhausted || q.low ? "font-semibold mod-warning-text" : "font-semibold"}>
                        {q.used}/{q.limit}{q.exhausted ? " · habis" : q.low ? ` · tinggal ${q.remaining}` : ""}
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
          <h2 className="mt-6 font-semibold">Acara terkini</h2>
          <ul className="mt-2 text-xs text-[var(--text)] space-y-1">
            {data.recent.map((ev, i) => (
              <li key={i} className="flex justify-between border-b border-[var(--border)] py-1">
                {/* Only a new customer's name is worth showing; other details are internal codes. */}
                <span>{EVENT_LABEL[ev.kind] ?? ev.kind}{ev.kind === "customer_created" && ev.detail ? `: ${ev.detail}` : ""}</span>
                <span className="text-muted">{formatTime(ev.created_at, locale)}</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </ModuleShell>
  );
}
