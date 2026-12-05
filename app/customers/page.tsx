"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

interface Summary {
  customers: {
    id: string;
    nickname: string;
    phone_e164: string;
    balance_sen: number;
    entry_count: number;
    unconfirmed: number;
    disputed: boolean;
    important_count?: number;
    unfinished_count?: number;
  }[];
  totals: { today: number; week: number; month: number; outstanding: number };
}

function rm(sen: number): string {
  return `RM${(sen / 100).toFixed(2)}`;
}

export default function CustomersPage() {
  const [data, setData] = useState<Summary | null>(null);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    const res = await fetch("/api/entries", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "summary" }),
    });
    setData(await res.json());
    setLoading(false);
  };
  useEffect(() => {
    load();
  }, []);

  async function recordPayment(customerId: string, balance: number) {
    const input = window.prompt(`Bayaran diterima (RM):`, (balance / 100).toFixed(2));
    if (!input) return;
    const sen = Math.round(parseFloat(input) * 100);
    if (!Number.isFinite(sen) || sen <= 0) return;
    await fetch("/api/entries", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "payment.record", customer_id: customerId, amount_sen: sen }),
    });
    load();
  }

  async function correct(customerId: string) {
    await fetch("/api/entries", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "correction.create", ref_entry_id: customerId }),
    });
  }

  return (
    <main className="min-h-screen px-4 py-8 max-w-md sm:max-w-2xl mx-auto pb-24">
      <div className="flex items-center gap-2 mb-4">
        <Link href="/" className="text-blue-400">← Utama</Link>
        <h1 className="text-xl font-bold">Papan Kedai</h1>
      </div>

      {data && (
        <div className="grid grid-cols-2 gap-2 mb-6 text-center">
          <div className="rounded-xl surface border p-3">
            <div className="text-xs text-muted">Hari ini</div>
            <div className="font-bold">{rm(data.totals.today)}</div>
          </div>
          <div className="rounded-xl surface border p-3">
            <div className="text-xs text-muted">Minggu ini</div>
            <div className="font-bold">{rm(data.totals.week)}</div>
          </div>
          <div className="rounded-xl surface border p-3">
            <div className="text-xs text-muted">Bulan ini</div>
            <div className="font-bold">{rm(data.totals.month)}</div>
          </div>
          <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3">
            <div className="text-xs text-emerald-300">Belum bayar</div>
            <div className="font-bold text-emerald-300">{rm(data.totals.outstanding)}</div>
          </div>
        </div>
      )}

      {loading && <p className="text-muted">Memuat…</p>}
      {data && data.customers.length === 0 && (
        <p className="text-muted text-center mt-10">
          Belum ada pelanggan. <Link href="/add-debt" className="text-blue-400 underline">Catat hutang pertama →</Link>
        </p>
      )}

      <ul className="space-y-3">
        {data?.customers.map((c) => (
          <li key={c.id} className="rounded-xl surface border p-4 sm:p-5">
            <div className="flex justify-between items-start">
              <div>
                <div className="font-semibold flex items-center gap-2 flex-wrap">
                  {c.nickname}
                  {c.disputed && <span className="text-xs bg-red-100 text-red-400 rounded px-1.5 py-0.5">Tak betul</span>}
                  {c.unconfirmed > 0 && <span className="text-xs bg-amber-100 text-amber-300 rounded px-1.5 py-0.5">{c.unconfirmed} belum sah</span>}
                  {(c.important_count ?? 0) > 0 && (
                    <span className="text-xs bg-amber-500/20 text-amber-400 rounded px-1.5 py-0.5">⭐ {c.important_count} penting</span>
                  )}
                  {(c.unfinished_count ?? 0) > 0 && (
                    <span className="text-xs bg-blue-500/20 text-blue-400 rounded px-1.5 py-0.5">{c.unfinished_count} belum selesai</span>
                  )}
                </div>
                <div className="text-xs text-muted">{c.entry_count} catatan</div>
              </div>
              <div className={`font-bold ${c.balance_sen > 0 ? "text-[var(--text)]" : "text-emerald-500"}`}>{rm(c.balance_sen)}</div>
            </div>
            {c.balance_sen > 0 && (
              <button
                onClick={() => recordPayment(c.id, c.balance_sen)}
                className="mt-3 w-full rounded-lg bg-emerald-600 text-white py-2 text-sm font-medium"
              >
                ✅ Dah bayar (rekod bayaran)
              </button>
            )}
          </li>
        ))}
      </ul>
    </main>
  );
}
