"use client";

import { ModuleShell, PhotoPicker } from "@/app/module-shell";
import { PriceInput } from "@/app/price-input";
import { useState } from "react";
import { downscaleImage } from "@/lib/image";
import { QuotaNote, useQuota } from "@/app/quota-note";

interface Item { name: string; qty: number; price_sen: number }

function rm(sen: number): string { return (sen / 100).toFixed(2); }

export default function SnapBillPage() {
  const [previews, setPreviews] = useState<string[]>([]);
  const [quota, setQuota] = useQuota("photo");
  const [items, setItems] = useState<Item[] | null>(null);
  const [customer, setCustomer] = useState("");
  const [phone, setPhone] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState<{
    bill_id: string;
    customer_id: string;
    wa_link: string | null;
    share_url: string;
    total: number;
    converted?: boolean;
  } | null>(null);
  const [copied, setCopied] = useState(false);
  const [myRole, setMyRole] = useState<"owner" | "helper" | null>(null);
  const [receipt, setReceipt] = useState<{ code: string; wa_link: string | null } | null>(null);

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []);
    e.target.value = ""; // allow re-picking the same file(s)
    if (!files.length) return;
    setError("");
    try {
      // Downscale before preview/send: phone photos can exceed Vercel's 4.5 MB body limit.
      const added: string[] = [];
      for (const file of files) added.push(await downscaleImage(file));
      setPreviews((prev) => [...prev, ...added]);
      setItems(null);
      setDone(null);
      setReceipt(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal baca imej.");
    }
  }

  function removePreview(idx: number) {
    setPreviews((prev) => prev.filter((_, i) => i !== idx));
    setItems(null);
    setDone(null);
    setReceipt(null);
  }

  async function readOnePhoto(dataUrl: string) {
    const base64 = dataUrl.split(",")[1];
    const res = await fetch("/api/ocr", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ image_base64: base64, kind: "order" }),
    });
    const json = await res.json();
    setQuota(json.quota);
    if (res.status === 413) throw new Error("Foto terlalu besar untuk dihantar — cuba ambil gambar dengan jarak lebih dekat.");
    if (!res.ok) throw new Error(json.error ?? "Tiada item dikesan pada salah satu foto.");
    if (!json.items?.length) return [];
    return json.items as Item[];
  }

  async function readPhoto() {
    if (!previews.length) return;
    // Each photo is one ILMU read: don't start a batch that the daily limit can't finish.
    if (quota && previews.length > quota.remaining) {
      setError(quota.remaining === 0
        ? "Had bacaan foto ILMU hari ini sudah habis. Taip item secara manual di bawah, atau cuba lagi esok."
        : `${previews.length} foto dipilih, tapi tinggal ${quota.remaining} bacaan foto hari ini. Buang ${previews.length - quota.remaining} foto dahulu.`);
      return;
    }
    setBusy(true); setError(""); setItems(null);
    const merged: Item[] = [];
    try {
      for (const p of previews) merged.push(...await readOnePhoto(p));
      setItems(merged);
      if (!merged.length) setError("Tiada item dikesan — boleh taip manual di bawah.");
    } catch (err) {
      setItems(merged);
      setError(err instanceof Error ? err.message : "Gagal baca foto.");
    } finally {
      setBusy(false);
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
      setCopied(false);
      if (json.my_role) setMyRole(json.my_role);
      setDone({
        bill_id: json.bill.id,
        customer_id: json.customer.id,
        wa_link: json.wa_link ?? null,
        share_url: json.bill_url ?? "",
        total: json.bill.total_sen,
      });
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
    setBusy(true); setError("");
    const res = await fetch("/api/entries", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "bill.send_for_confirmation", bill_id: done.bill_id }),
    });
    const json = await res.json();
    setBusy(false);
    if (res.ok) {
      setCopied(false);
      setDone({
        ...done,
        wa_link: json.wa_link ?? null,
        share_url: json.confirm_url ?? done.share_url,
        converted: true,
      });
    } else {
      setError(json.error ?? "Gagal tukar bil kepada hutang.");
    }
  }

  async function copyShareLink() {
    if (!done?.share_url) return;
    try {
      await navigator.clipboard.writeText(done.share_url);
      setCopied(true);
    } catch {
      // Clipboard unavailable: visible link below remains selectable.
    }
  }

  function removeItem(idx: number) {
    if (!items) return;
    setItems(items.filter((_, i) => i !== idx));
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
          <PhotoPicker label={previews.length ? "Tambah foto lagi" : "Ambil foto pesanan"} onChange={onFile} multiple />
          {previews.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-2">
              {previews.map((p, idx) => (
                <div key={idx} className="relative">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={p} alt={`pesanan ${idx + 1}`} className="rounded-xl max-h-48 object-cover" />
                  <button
                    type="button"
                    onClick={() => removePreview(idx)}
                    aria-label="Buang foto"
                    className="absolute top-1 right-1 h-6 w-6 rounded-full bg-black/60 text-white text-xs font-bold"
                  >×</button>
                </div>
              ))}
            </div>
          )}
          <QuotaNote quota={quota} always />
          {previews.length > 0 && !items && (
            <button onClick={readPhoto} disabled={busy} className="mt-3 w-full rounded-xl mod-button py-3 font-semibold disabled:opacity-40">
              {busy ? "ILMU sedang baca…" : "Baca pesanan"}
            </button>
          )}
          {!items && (
            <button
              type="button"
              onClick={() => { setError(""); setItems([{ name: "", qty: 1, price_sen: 0 }]); }}
              className="mt-2 w-full rounded-xl surface border py-2.5 text-sm font-medium"
            >
              Atau taip item secara manual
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
                <li key={idx} className="flex items-center gap-1.5">
                  <div className="item-grid flex-1">
                    <input aria-label="Nama item" value={item.name} onChange={(e) => editItem(idx, "name", e.target.value)} className="rounded border border-[var(--border)] p-2 text-sm" placeholder="Nama item" />
                    <input aria-label="Kuantiti" type="number" min={1} value={item.qty} onChange={(e) => editItem(idx, "qty", e.target.value)} className="rounded border border-[var(--border)] p-2 text-sm" />
                    <PriceInput value={item.price_sen} onChange={(sen) => editItem(idx, "price_sen", String(sen / 100))} />
                  </div>
                  {items.length > 1 && (
                    <button type="button" onClick={() => removeItem(idx)} aria-label="Buang item" className="px-2 text-sm text-muted hover:text-[var(--red)]">×</button>
                  )}
                </li>
              ))}
            </ul>
            <button onClick={addItem} className="mt-2 text-sm mod-link">+ Tambah item</button>
            <div className="mt-3 flex justify-between font-bold"><span>Jumlah</span><span>RM{rm(total)}</span></div>

            <input value={customer} onChange={(e) => setCustomer(e.target.value)} className="mt-3 w-full rounded-lg border border-[var(--border)] p-2" placeholder="Nama pelanggan" />
            <input value={phone} onChange={(e) => setPhone(e.target.value)} className="mt-2 w-full rounded-lg border border-[var(--border)] p-2" placeholder="No. WhatsApp (cth 0123456789)" />

            <button onClick={makeBill} disabled={!customer.trim() || !items.some((i) => i.name.trim()) || busy} className="mt-3 w-full rounded-xl mod-button py-3 font-semibold disabled:opacity-40">
              Sediakan bil
            </button>
          </div>
        )}
      </div>
      {done && (
        <div className="mt-6 rounded-xl mod-success border border-emerald-600 p-4">
          <p className="font-semibold mod-success-text">
            {done.converted ? "Bil jadi hutang — sedia disahkan" : "Bil sedia"} · RM{rm(done.total)}
          </p>
          {done.wa_link ? (
            <a href={done.wa_link} target="_blank" rel="noreferrer" className="mt-3 block text-center rounded-xl mod-button py-3 font-semibold">
              {done.converted ? "Hantar pautan sah di WhatsApp" : "Hantar bil di WhatsApp"}
            </a>
          ) : done.share_url && (
            <div className="mt-3">
              <button type="button" onClick={copyShareLink} className="w-full rounded-xl mod-button py-3 font-semibold">
                {copied ? "Pautan disalin" : "Salin pautan pelanggan"}
              </button>
              <p className="text-xs text-muted mt-1 break-all">{done.share_url}</p>
            </div>
          )}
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
          ) : myRole === "helper" ? (
            <div className="mt-2">
              <button onClick={sendForConfirm} className="w-full rounded-xl mod-button py-2 text-sm font-semibold">
                Bayar nanti → hutang
              </button>
              <p className="text-xs text-muted mt-2 text-center">
                Hanya pemilik boleh tekan Dah bayar (selepas semak bank/e-wallet sendiri).
              </p>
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
