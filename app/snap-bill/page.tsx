"use client";

import { ModuleShell, PhotoPicker } from "@/app/module-shell";
import { useState } from "react";
import { downscaleImage } from "@/lib/image";

interface Item { name: string; qty: number; price_sen: number }

function rm(sen: number): string { return (sen / 100).toFixed(2); }

export default function SnapBillPage() {
  const [preview, setPreview] = useState<string | null>(null);
  const [items, setItems] = useState<Item[] | null>(null);
  const [customer, setCustomer] = useState("");
  const [phone, setPhone] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState<{ bill_id: string; customer_id: string; wa_link: string; total: number } | null>(null);
  const [receipt, setReceipt] = useState<{ code: string; wa_link: string | null } | null>(null);

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError("");
    try {
      // Downscale before preview/send: phone photos can exceed Vercel's 4.5 MB body limit.
      setPreview(await downscaleImage(file));
      setItems(null);
      setDone(null);
      setReceipt(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal baca imej.");
    }
  }

  async function readPhoto() {
    if (!preview) return;
    setBusy(true); setError(""); setItems(null);
    const base64 = preview.split(",")[1];
    const res = await fetch("/api/ocr", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ image_base64: base64, kind: "order" }),
    });
    const json = await res.json();
    setBusy(false);
    if (res.status === 413) {
      setError("Foto terlalu besar untuk dihantar — cuba ambil gambar dengan jarak lebih dekat.");
      setItems([]);
      return;
    }
    if (res.ok && json.items?.length) {
      setItems(json.items);
    } else {
      setError(json.error ?? "Tiada item dikesan — boleh taip manual di bawah.");
      setItems([]);
    }
  }

  async function makeBill() {
    if (!items?.length || !customer.trim()) return;
    setBusy(true);
    const res = await fetch("/api/entries", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "bill.create", customer_nickname: customer, customer_phone: phone, items }),
    });
    const json = await res.json();
    setBusy(false);
    if (res.ok) {
      setReceipt(null);
      setDone({ bill_id: json.bill.id, customer_id: json.customer.id, wa_link: json.wa_link, total: json.bill.total_sen });
    }
    else setError(json.error ?? "gagal");
  }

  async function markPaid() {
    if (!done) return;
    setBusy(true); setError("");
    const res = await fetch("/api/entries", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "payment.record", customer_id: done.customer_id, amount_sen: done.total, bill_id: done.bill_id }),
    });
    const json = await res.json();
    setBusy(false);
    if (!res.ok) {
      setError(json.error ?? "Gagal rekod bayaran — cuba lagi.");
      return;
    }
    setReceipt({ code: json.code, wa_link: json.wa_link ?? null });
  }

  async function sendForConfirm() {
    if (!done) return;
    setBusy(true);
    const res = await fetch("/api/entries", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "bill.send_for_confirmation", bill_id: done.bill_id }),
    });
    const json = await res.json();
    setBusy(false);
    if (res.ok) {
      setDone({ ...done, wa_link: json.wa_link });
      alert("Bil jadi hutang — sedia dihantar untuk disahkan oleh pelanggan.");
    }
  }

  function editItem(idx: number, field: keyof Item, value: string) {
    if (!items) return;
    const next = [...items];
    if (field === "name") next[idx].name = value;
    if (field === "qty") next[idx].qty = Math.max(1, parseInt(value, 10) || 1);
    if (field === "price_sen") next[idx].price_sen = Math.max(0, Math.round(parseFloat(value) * 100) || 0);
    setItems(next);
  }

  function addItem() { setItems([...(items ?? []), { name: "", qty: 1, price_sen: 0 }]); }

  const total = items?.reduce((t, i) => t + i.qty * i.price_sen, 0) ?? 0;

  return (
    <ModuleShell title="Bil Kilat" path="/snap-bill">

      <div className="photo-review">
        <div className="photo-source">
          <PhotoPicker label={preview ? "Tukar foto" : "Ambil foto pesanan"} onChange={onFile} />
          {preview && (
            <img src={preview} alt="pesanan" className="mt-3 rounded-xl max-h-48 object-cover" />
          )}
          {preview && !items && (
            <button onClick={readPhoto} disabled={busy} className="mt-3 w-full rounded-xl mod-button py-3 font-semibold disabled:opacity-40">
              {busy ? "ILMU sedang baca…" : "Baca pesanan"}
            </button>
          )}
          {error && <p className="mt-3 mod-error-text text-sm">{error}</p>}

        </div>
        {items && (
          <div className="review-fields rounded-xl surface border p-4">
            <p className="text-sm text-muted mb-2">Semak item (jumlah dikira oleh kod):</p>
            <div className="item-grid item-labels" aria-hidden="true"><span>Item</span><span>Kuantiti</span><span>Harga seunit</span></div>
            <ul className="space-y-2">
              {items.map((item, idx) => (
                <li key={idx} className="item-grid">
                  <input aria-label="Nama item" value={item.name} onChange={(e) => editItem(idx, "name", e.target.value)} className="rounded border border-[var(--border)] p-2 text-sm" placeholder="item" />
                  <input aria-label="Kuantiti" type="number" min={1} value={item.qty} onChange={(e) => editItem(idx, "qty", e.target.value)} className="rounded border border-[var(--border)] p-2 text-sm" />
                  <input aria-label="Harga seunit (RM)" type="number" step="0.01" min={0} value={rm(item.price_sen)} onChange={(e) => editItem(idx, "price_sen", e.target.value)} className="rounded border border-[var(--border)] p-2 text-sm" />
                </li>
              ))}
            </ul>
            <button onClick={addItem} className="mt-2 text-sm mod-link">+ Tambah item</button>
            <div className="mt-3 flex justify-between font-bold"><span>Jumlah</span><span>RM{rm(total)}</span></div>

            <input value={customer} onChange={(e) => setCustomer(e.target.value)} className="mt-3 w-full rounded-lg border border-[var(--border)] p-2" placeholder="Nama pelanggan" />
            <input value={phone} onChange={(e) => setPhone(e.target.value)} className="mt-2 w-full rounded-lg border border-[var(--border)] p-2" placeholder="No. WhatsApp (cth 0123456789)" />

            <button onClick={makeBill} disabled={!customer.trim() || busy} className="mt-3 w-full rounded-xl mod-button py-3 font-semibold disabled:opacity-40">
              Sediakan bil
            </button>
          </div>
        )}
      </div>
      {done && (
        <div className="mt-6 rounded-xl mod-success border border-emerald-600 p-4">
          <p className="font-semibold mod-success-text">Bil sedia · RM{rm(done.total)}</p>
          <a href={done.wa_link} target="_blank" rel="noreferrer" className="mt-3 block text-center rounded-xl mod-button py-3 font-semibold">
            Hantar bil di WhatsApp
          </a>
          {receipt ? (
            <div className="mt-3 rounded-lg bg-[var(--card)] border border-emerald-600 p-3 text-sm">
              <p className="mod-success-text font-semibold">Resit dimeterai</p>
              <p className="mt-1">Kod resit: <span className="font-mono font-bold">{receipt.code}</span></p>
              {receipt.wa_link ? (
                <a href={receipt.wa_link} target="_blank" rel="noreferrer" className="mt-2 block text-center rounded-lg mod-button py-2 font-semibold">
                  Hantar resit di WhatsApp
                </a>
              ) : (
                <p className="text-muted mt-2 text-xs">Tiada nombor WhatsApp pelanggan — resit direkodkan dalam rantaian sahaja.</p>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2 mt-2">
              <button onClick={markPaid} className="rounded-xl mod-button py-2 text-sm font-semibold">
                Dah bayar → resit
              </button>
              <button onClick={sendForConfirm} className="rounded-xl mod-button py-2 text-sm font-semibold">
                Bayar nanti → hutang
              </button>
            </div>
          )}
          <p className="text-xs text-muted mt-2">Dah bayar: hanya tekan selepas semak aplikasi bank/e-wallet sendiri.</p>
        </div>
      )}
    </ModuleShell>
  );
}
