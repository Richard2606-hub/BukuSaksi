"use client";

import { ModuleShell } from "@/app/module-shell";
import { useEffect, useState } from "react";

interface Ukur {
  counts: Record<string, number>;
  dispute_rate: number | null;
  customer_count: number;
  ilmu_configured: boolean;
  recent: { kind: string; detail: string; created_at: string }[];
}

export default function UkurPage() {
  const [data, setData] = useState<Ukur | null>(null);
  useEffect(() => {
    fetch("/api/ukur").then((r) => r.json()).then(setData);
  }, []);

  return (
    <ModuleShell title="Ukur" path="/ukur">
      {!data && <p className="text-muted">Memuat…</p>}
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
          <h2 className="mt-6 font-semibold">Acara terkini</h2>
          <ul className="mt-2 text-xs text-[var(--text)] space-y-1">
            {data.recent.map((ev, i) => (
              <li key={i} className="flex justify-between border-b border-[var(--border)] py-1">
                <span>{ev.kind}{ev.detail ? ` · ${ev.detail}` : ""}</span>
                <span className="text-muted">{new Date(ev.created_at).toLocaleTimeString()}</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </ModuleShell>
  );
}
