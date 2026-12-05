"use client";

import { ModuleShell } from "@/app/module-shell";
import { PriceInput } from "@/app/price-input";
import { waLink } from "@/lib/wa";
import { useEffect, useState } from "react";
import Link from "next/link";

interface Summary {
  customers: {
    id: string;
    nickname: string;
    phone_e164: string;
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

function rm(sen: number): string {
  return `RM${(sen / 100).toFixed(2)}`;
}

export default function CustomersPage() {
  const [data, setData] = useState<Summary | null>(null);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [error, setError] = useState("");
  const [editing, setEditing] = useState<{ id: string; nickname: string; phone: string } | null>(null);
  const [paying, setPaying] = useState<{ id: string; amount_sen: number } | null>(null);
  const [receipt, setReceipt] = useState<{ customerId: string; code: string; wa_link: string | null } | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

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
    let alive = true;
    fetch("/api/entries", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "summary" }),
    })
      .then((r) => r.json())
      .then((d) => {
        if (!alive) return;
        setData(d);
        setLoading(false);
      })
      .catch(() => {
        if (alive) setLoading(false);
      });
    return () => { alive = false; };
  }, []);

  async function submitPayment() {
    if (!paying || paying.amount_sen <= 0) return;
    setError("");
    const res = await fetch("/api/entries", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "payment.record", customer_id: paying.id, amount_sen: paying.amount_sen }),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(json.error ?? "Gagal rekod bayaran.");
      return;
    }
    setReceipt({ customerId: paying.id, code: json.code, wa_link: json.wa_link ?? null });
    setPaying(null);
    load();
  }

  async function copyViewLink(customerId: string, viewToken: string) {
    const url = `${window.location.origin}/c/${viewToken}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(customerId);
    } catch {
      // Clipboard unavailable: fallback to opening the record link directly.
    }
  }

  async function saveContact() {
    if (!editing) return;
    setError("");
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
      setError((await res.json().catch(() => ({}))).error ?? "Gagal simpan maklumat pelanggan.");
      return;
    }
    setEditing(null);
    load();
  }

  const isOwner = data?.my_role !== "helper";
  const q = query.trim().toLowerCase();
  const visibleCustomers = (data?.customers ?? []).filter(
    (c) => !q || c.nickname.toLowerCase().includes(q) || c.phone_e164.toLowerCase().includes(q)
  );

  return (
    <ModuleShell title="Pelanggan" path="/customers">

      {data && (
        <>
          <div className="balance-summary"><span>Jumlah belum bayar</span><strong>{rm(data.totals.outstanding)}</strong></div>
          <dl className="report-grid grid grid-cols-3 gap-2">
            {([["Hari ini", data.totals.today], ["Minggu ini", data.totals.week], ["Bulan ini", data.totals.month]] as const).map(([label, amount]) => (
              <div key={label}><dt className="text-sm text-muted">{label}</dt><dd className="font-bold">{rm(amount)}</dd></div>
            ))}
          </dl>
          <h2 className="mb-3">Baki pelanggan</h2>
          {data.customers.length > 0 && (
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Cari nama atau no. WhatsApp…"
              aria-label="Cari pelanggan"
              className="mb-4 w-full rounded-xl border border-[var(--border)] p-2.5 text-sm"
            />
          )}
        </>
      )}

      {error && <p role="alert" className="mb-3 mod-error-text text-sm">{error}</p>}
      {loading && <p className="text-muted">Memuat…</p>}
      {data && data.customers.length === 0 && (
        <p className="text-muted text-center mt-10">
          Belum ada pelanggan. <Link href="/add-debt" className="mod-link underline">Catat hutang pertama →</Link>
        </p>
      )}
      {data && data.customers.length > 0 && visibleCustomers.length === 0 && (
        <p className="text-muted text-center mt-6 text-sm">Tiada pelanggan sepadan dengan carian.</p>
      )}

      <ul className="space-y-3">
        {visibleCustomers.map((c) => (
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
              <div className={`font-bold ${c.balance_sen > 0 ? "text-[var(--text)]" : "mod-success-text"}`}>{rm(c.balance_sen)}</div>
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
            {c.view_token && (
              <div className="mt-3 grid grid-cols-2 gap-2">
                <Link href={`/c/${c.view_token}`} className="text-center rounded-lg surface border py-2 text-sm font-medium">
                  Lihat rekod
                </Link>
                <button
                  type="button"
                  onClick={() => copyViewLink(c.id, c.view_token!)}
                  className="rounded-lg surface border py-2 text-sm font-medium"
                >
                  {copiedId === c.id ? "Pautan disalin" : "Salin pautan"}
                </button>
              </div>
            )}
            {receipt?.customerId === c.id && (
              <div className="mt-3 rounded-lg mod-success border border-emerald-600 p-3 text-sm">
                <p className="mod-success-text font-semibold">Bayaran direkod · Kod resit: <span className="font-mono">{receipt.code}</span></p>
                {receipt.wa_link && (
                  <a href={receipt.wa_link} target="_blank" rel="noreferrer" className="mt-2 block text-center rounded-lg mod-button py-2 font-semibold">
                    Hantar resit di WhatsApp
                  </a>
                )}
              </div>
            )}
            {c.balance_sen > 0 && (
              isOwner ? (
                paying?.id === c.id ? (
                  <div className="mt-3 rounded-lg surface border p-3 space-y-2">
                    <label className="text-xs text-muted block">Bayaran diterima (RM):</label>
                    <PriceInput value={paying.amount_sen} onChange={(sen) => setPaying({ id: c.id, amount_sen: sen })} />
                    <div className="grid grid-cols-2 gap-2">
                      <button type="button" onClick={submitPayment} disabled={paying.amount_sen <= 0} className="rounded-lg mod-button py-2 text-sm font-medium disabled:opacity-40">
                        Sahkan bayaran
                      </button>
                      <button type="button" onClick={() => setPaying(null)} className="rounded-lg surface border py-2 text-sm font-medium">
                        Batal
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    onClick={() => { setReceipt(null); setPaying({ id: c.id, amount_sen: c.balance_sen }); }}
                    className="mt-3 w-full rounded-lg mod-button py-2 text-sm font-medium"
                  >
                    Dah bayar (rekod bayaran)
                  </button>
                )
              ) : (
                <p className="mt-3 w-full rounded-lg surface border py-2 text-xs text-muted text-center">
                  Hanya pemilik boleh rekod bayaran
                </p>
              )
            )}
            {c.phone_e164 && c.balance_sen > 0 && (
              <a
                href={waLink(c.phone_e164, `Hai ${c.nickname}! Baki anda masih ${rm(c.balance_sen)}. Boleh settled bila-bila masa. Terima kasih!`)}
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
