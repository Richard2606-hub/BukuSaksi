"use client";

import { ModuleShell } from "@/app/module-shell";
import { waLink } from "@/lib/wa";
import { WA } from "@/lib/dictionaries/wa";
import { fmt } from "@/lib/i18n";
import { MessageLanguage, useMessageLang } from "@/app/message-language";
import { ringgitToSen, senToDisplay } from "@/lib/totals";
import { useCallback, useEffect, useState } from "react";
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
  my_role?: "owner" | "helper";
}

export default function CustomersPage() {
  const msgLang = useMessageLang();
  const [data, setData] = useState<Summary | null>(null);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState<{ id: string; nickname: string; phone: string } | null>(null);

  const load = useCallback(() => {
    fetch("/api/entries", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "summary" }),
    })
      .then(async (res) => {
        const json = await res.json().catch(() => ({}));
        // An error body (signed out, no shop) has no totals: never render it as data.
        if (res.ok) setData(json);
        else setError(json.error ?? "Gagal memuat pelanggan.");
      })
      .catch(() => setError("Gagal memuat pelanggan."));
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  async function recordPayment(customerId: string, balance: number) {
    const input = window.prompt(`Bayaran diterima (RM):`, (balance / 100).toFixed(2));
    if (!input) return;
    const sen = ringgitToSen(input); // "1,000" is RM1000, not RM1
    if (!Number.isFinite(sen) || sen <= 0) return;
    const res = await fetch("/api/entries", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "payment.record", customer_id: customerId, amount_sen: sen }),
    });
    // e.g. a helper: only the owner may record money received
    if (!res.ok) window.alert((await res.json().catch(() => ({}))).error ?? "Gagal rekod bayaran.");
    load();
  }

  async function saveContact() {
    if (!editing) return;
    const res = await fetch("/api/entries", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "customer.update",
        customer_id: editing.id,
        nickname: editing.nickname,
        phone: editing.phone,
      }),
    });
    if (!res.ok) {
      window.alert((await res.json().catch(() => ({}))).error ?? "Gagal simpan maklumat pelanggan.");
      return;
    }
    setEditing(null);
    load();
  }

  const isOwner = data?.my_role !== "helper";

  return (
    <ModuleShell title="Pelanggan" path="/customers">

      {data && data.customers.length > 0 && (
        <>
          <div className="balance-summary"><span>Jumlah belum bayar</span><strong>{senToDisplay(data.totals.outstanding)}</strong></div>
          <dl className="report-grid grid grid-cols-3 gap-2">
            {([["Hari ini", data.totals.today], ["Minggu ini", data.totals.week], ["Bulan ini", data.totals.month]] as const).map(([label, amount]) => (
              <div key={label}><dt className="text-sm text-muted">{label}</dt><dd className="font-bold">{senToDisplay(amount)}</dd></div>
            ))}
          </dl>
          <h2 className="mb-3">Baki pelanggan</h2>
          {data.customers.some((c) => c.phone_e164 && c.balance_sen > 0) && <div className="mb-3"><MessageLanguage {...msgLang} /></div>}
        </>
      )}

      {error && <p className="mod-error-text">{error}</p>}
      {!data && !error && <p className="text-muted">Memuat…</p>}
      {data && data.customers.length === 0 && (
        <div className="rounded-xl surface border p-5">
          <p className="font-semibold">Belum ada pelanggan.</p>
          <p className="text-sm text-muted mt-1">Pelanggan muncul di sini selepas hutang atau bil pertama mereka dicatat. Anda juga boleh import halaman buku 555 lama.</p>
          <Link href="/add-debt" className="mt-4 block text-center rounded-xl mod-button py-3 font-semibold">Catat hutang pertama</Link>
          <Link href="/import" className="mt-2 block text-center rounded-xl mod-outline border py-3 font-semibold">Import buku 555</Link>
        </div>
      )}

      <ul className="space-y-3">
        {data?.customers.map((c) => (
          <li key={c.id} className="rounded-xl surface border p-4 sm:p-5">
            <div className="flex justify-between items-start">
              <div>
                <div className="font-semibold flex items-center gap-2 flex-wrap">
                  {c.nickname}
                  {c.disputed && <span className="text-xs mod-error mod-error-text rounded px-1.5 py-0.5">Tak betul</span>}
                  {c.unconfirmed > 0 && <span className="text-xs mod-warning mod-warning-text rounded px-1.5 py-0.5">{c.unconfirmed} belum sah</span>}
                  {(c.important_count ?? 0) > 0 && (
                    <span className="text-xs mod-warning mod-warning-text rounded px-1.5 py-0.5">{c.important_count} penting</span>
                  )}
                  {(c.unfinished_count ?? 0) > 0 && (
                    <span className="text-xs surface border rounded px-1.5 py-0.5">{c.unfinished_count} belum selesai</span>
                  )}
                </div>
                <div className="text-xs text-muted">
                  {c.entry_count} catatan{c.phone_e164 ? ` · ${c.phone_e164}` : " · tiada no. WhatsApp"}
                </div>
              </div>
              <div className={`font-bold ${c.balance_sen > 0 ? "text-[var(--text)]" : "mod-success-text"}`}>{senToDisplay(c.balance_sen)}</div>
            </div>
            {editing?.id === c.id ? (
              <div className="mt-3 space-y-2">
                <input
                  value={editing.nickname}
                  onChange={(e) => setEditing({ ...editing, nickname: e.target.value })}
                  className="w-full rounded-lg border border-[var(--border)] p-2 text-sm"
                  placeholder="Nama pelanggan"
                  aria-label="Nama pelanggan"
                />
                <input
                  value={editing.phone}
                  onChange={(e) => setEditing({ ...editing, phone: e.target.value })}
                  className="w-full rounded-lg border border-[var(--border)] p-2 text-sm"
                  placeholder="No. WhatsApp (cth 0123456789)"
                  aria-label="No. WhatsApp"
                  inputMode="tel"
                />
                <div className="grid grid-cols-2 gap-2">
                  <button onClick={saveContact} className="rounded-lg mod-button py-2 text-sm font-medium">Simpan</button>
                  <button onClick={() => setEditing(null)} className="rounded-lg surface border py-2 text-sm font-medium">Batal</button>
                </div>
              </div>
            ) : isOwner && (
              <button
                onClick={() => setEditing({ id: c.id, nickname: c.nickname, phone: c.phone_e164 })}
                className="mt-3 w-full rounded-lg surface border py-2 text-sm font-medium"
              >
                Edit maklumat pelanggan
              </button>
            )}
            {c.balance_sen > 0 && (
              isOwner ? (
                <button
                  onClick={() => recordPayment(c.id, c.balance_sen)}
                  className="mt-3 w-full rounded-lg mod-button py-2 text-sm font-medium"
                >
                  Dah bayar (rekod bayaran)
                </button>
              ) : (
                <p className="mt-3 w-full rounded-lg surface border py-2 text-xs text-muted text-center">
                  Hanya pemilik boleh rekod bayaran
                </p>
              )
            )}
            {c.phone_e164 && c.balance_sen > 0 && (
              <a
                href={waLink(c.phone_e164, fmt(WA[msgLang.value].balanceNudge, { name: c.nickname, amount: senToDisplay(c.balance_sen) }))}
                target="_blank"
                rel="noreferrer"
                className="mt-2 block text-center rounded-lg surface border py-2 text-sm font-medium"
              >
                Hantar peringatan di WhatsApp
              </a>
            )}
          </li>
        ))}
      </ul>
    </ModuleShell>
  );
}
