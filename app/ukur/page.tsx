"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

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
    <main className="min-h-screen bg-slate-50 px-4 py-8 max-w-md sm:max-w-2xl mx-auto">
      <div className="flex items-center gap-2 mb-4">
        <Link href="/" className="text-blue-600">← Utama</Link>
        <h1 className="text-xl font-bold">Ukur (log penggunaan)</h1>
      </div>
      {!data && <p className="text-slate-500">Memuat…</p>}
      {data && (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-center">
            <div className="rounded-xl bg-white border p-3">
              <div className="text-xs text-slate-500">Pelanggan</div>
              <div className="font-bold">{data.customer_count}</div>
            </div>
            <div className="rounded-xl bg-white border p-3">
              <div className="text-xs text-slate-500">Disahkan (Ya, betul)</div>
              <div className="font-bold text-emerald-700">{data.counts["entry_confirm"] ?? 0}</div>
            </div>
            <div className="rounded-xl bg-white border p-3">
              <div className="text-xs text-slate-500">Pertikaian</div>
              <div className="font-bold text-red-700">{data.counts["entry_dispute"] ?? 0}</div>
            </div>
            <div className="rounded-xl bg-white border p-3">
              <div className="text-xs text-slate-500">Kadar pertikaian</div>
              <div className="font-bold">{data.dispute_rate == null ? "—" : `${(data.dispute_rate * 100).toFixed(0)}%`}</div>
            </div>
            <div className="rounded-xl bg-white border p-3">
              <div className="text-xs text-slate-500">Hutang dicatat</div>
              <div className="font-bold">{data.counts["entry_debt"] ?? 0}</div>
            </div>
            <div className="rounded-xl bg-white border p-3">
              <div className="text-xs text-slate-500">Peringatan didraf</div>
              <div className="font-bold">{data.counts["reminder_drafted"] ?? 0}</div>
            </div>
          </div>
          <p className="mt-4 text-xs text-slate-500">
            ILMU API: {data.ilmu_configured ? "dikonfigurasi ✅" : "belum — set ILMU_API_KEY dalam .env.local"}
          </p>
          <h2 className="mt-6 font-semibold">Acara terkini</h2>
          <ul className="mt-2 text-xs text-slate-600 space-y-1">
            {data.recent.map((ev, i) => (
              <li key={i} className="flex justify-between border-b border-slate-100 py-1">
                <span>{ev.kind}{ev.detail ? ` · ${ev.detail}` : ""}</span>
                <span className="text-slate-400">{new Date(ev.created_at).toLocaleTimeString()}</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </main>
  );
}
