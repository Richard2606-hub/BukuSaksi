"use client";

import { senToDisplay } from "@/lib/totals";
import { ModuleShell, PhotoPicker } from "@/app/module-shell";
import { PriceInput } from "@/app/price-input";
import { useState } from "react";
import { downscaleImage } from "@/lib/image";
import { QuotaNote, useQuota } from "@/app/quota-note";
import { MessageLanguage, useMessageLang } from "@/app/message-language";

interface Item { name: string; qty: number; price_sen: number }

export default function SnapBillPage() {
  const msgLang = useMessageLang();
  const [previews, setPreviews] = useState<string[]>([]);
  const [quota, setQuota] = useQuota("photo");
  const [items, setItems] = useState<Item[] | null>(null);
  const [customer, setCustomer] = useState("");
  const [phone, setPhone] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [hint, setHint] = useState("");
  // link: the bill view link, then the confirm link once the bill becomes a debt.
  const [done, setDone] = useState<{ bill_id: string; customer_id: string; wa_link: string | null; link: string; total: number } | null>(null);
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
    // The host's 413 page is not JSON, so check it before parsing.
    if (res.status === 413) throw new Error("Foto terlalu besar untuk dihantar — cuba ambil gambar dengan jarak lebih dekat.");
    const json = await res.json().catch(() => ({}));
    setQuota(json.quota);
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
    try {
      const merged: Item[] = [];
      for (const p of previews) merged.push(...await readOnePhoto(p));
      setItems(merged);
      if (!merged.length) setError("Tiada item dikesan — boleh taip manual di bawah.");
    } catch (err) {
      setItems([]);
      setError(err instanceof Error ? err.message : "Gagal baca foto.");
    } finally {
      setBusy(false);
    }
  }

  async function makeBill() {
    if (!items?.length) return setHint("Tambah sekurang-kurangnya satu item.");
    if (!customer.trim()) {
      setHint("Tulis nama pelanggan dahulu.");
      document.getElementById("bill-customer")?.focus();
      return;
    }
    setBusy(true); setError(""); setHint("");
    const res = await fetch("/api/entries", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "bill.create", customer_nickname: customer, customer_phone: phone, items, msg_lang: msgLang.value }),
    });
    const json = await res.json().catch(() => ({}));
    setBusy(false);
    if (res.ok) {
      setReceipt(null);
      if (json.my_role) setMyRole(json.my_role);
      setDone({ bill_id: json.bill.id, customer_id: json.customer.id, wa_link: json.wa_link ?? null, link: json.bill_url, total: json.bill.total_sen });
    }
    else setError(json.error ?? "gagal");
  }

  async function markPaid() {
    if (!done) return;
    setBusy(true); setError("");
    const res = await fetch("/api/entries", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "payment.record", customer_id: done.customer_id, amount_sen: done.total, bill_id: done.bill_id, msg_lang: msgLang.value }),
    });
    const json = await res.json().catch(() => ({}));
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
      body: JSON.stringify({ action: "bill.send_for_confirmation", bill_id: done.bill_id, msg_lang: msgLang.value }),
    });
    const json = await res.json().catch(() => ({}));
    setBusy(false);
    if (res.ok) {
      setDone({ ...done, wa_link: json.wa_link ?? null, link: json.confirm_url });
      alert("Bil jadi hutang — sedia dihantar untuk disahkan oleh pelanggan.");
    } else {
      setError(json.error ?? "Gagal jadikan hutang — cuba lagi.");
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
          <PhotoPicker label={previews.length ? "Tambah foto lagi" : "Ambil foto pesanan"} onChange={onFile} multiple />
          {previews.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-2">
              {previews.map((p, idx) => (
                <div key={idx} className="relative">
                  {/* eslint-disable-next-line @next/next/no-img-element -- local data-URL preview, nothing to optimise */}
                  <img src={p} alt={`pesanan ${idx + 1}`} className="rounded-xl max-h-48 object-cover" />
                  <button
                    type="button"
                    onClick={() => removePreview(idx)}
                    aria-label={`Buang foto ${idx + 1}`}
                    className="absolute top-0 right-0 h-11 w-11 flex items-center justify-center"
                  >
                    <span aria-hidden="true" className="h-7 w-7 flex items-center justify-center rounded-full bg-black/60 text-white text-sm font-bold">×</span>
                  </button>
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
          {error && <p className="mt-3 mod-error-text text-sm">{error}</p>}

        </div>
        {items && (
          <div className="review-fields rounded-xl surface border p-4">
            <p className="text-sm text-muted mb-2">Semak item</p>
            <div className="item-grid item-labels" aria-hidden="true"><span>Item</span><span>Kuantiti</span><span>Harga seunit</span></div>
            <ul className="space-y-2">
              {items.map((item, idx) => (
                <li key={idx} className="item-grid">
                  <input aria-label="Nama item" value={item.name} onChange={(e) => editItem(idx, "name", e.target.value)} className="rounded border border-[var(--border)] p-2 text-sm" placeholder="item" />
                  <input aria-label="Kuantiti" type="number" min={1} value={item.qty} onChange={(e) => editItem(idx, "qty", e.target.value)} className="rounded border border-[var(--border)] p-2 text-sm" />
                  <PriceInput value={item.price_sen} onChange={(sen) => editItem(idx, "price_sen", String(sen / 100))} />
                </li>
              ))}
            </ul>
            <button onClick={addItem} className="mt-2 text-sm mod-link">+ Tambah item</button>
            <div className="mt-3 flex justify-between font-bold"><span>Jumlah</span><span>{senToDisplay(total)}</span></div>

            <label htmlFor="bill-customer" className="block text-xs text-muted mt-4 mb-1">Nama pelanggan</label>
            <input id="bill-customer" value={customer} onChange={(e) => { setCustomer(e.target.value); setHint(""); }} className="w-full rounded-lg border border-[var(--border)] p-2" />
            <label htmlFor="bill-phone" className="block text-xs text-muted mt-3 mb-1">No. WhatsApp (pilihan)</label>
            <input id="bill-phone" value={phone} onChange={(e) => setPhone(e.target.value)} className="w-full rounded-lg border border-[var(--border)] p-2" placeholder="cth 0123456789" inputMode="tel" autoComplete="off" />
            <MessageLanguage {...msgLang} />

            <button onClick={makeBill} disabled={busy} className="mt-3 w-full rounded-xl mod-button py-3 font-semibold disabled:opacity-40">
              {busy && !done ? "Menyediakan…" : "Sediakan bil"}
            </button>
            {hint && <p className="mt-2 mod-error-text text-sm">{hint}</p>}
          </div>
        )}
      </div>
      {done && (
        <div className="mt-6 rounded-xl mod-success border p-4">
          <p className="font-semibold mod-success-text">Bil sedia · {senToDisplay(done.total)}</p>
          {done.wa_link ? (
            <a href={done.wa_link} target="_blank" rel="noreferrer" className="mt-3 block text-center rounded-xl mod-button py-3 font-semibold">
              Hantar bil di WhatsApp
            </a>
          ) : (
            <p className="text-xs text-muted mt-2 break-all">Tiada nombor WhatsApp — hantar pautan ini kepada pelanggan: {done.link}</p>
          )}
          {receipt ? (
            <div className="mt-3 rounded-lg bg-[var(--card)] border border-[var(--accent)] p-3 text-sm">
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
              <button onClick={sendForConfirm} disabled={busy} className="w-full rounded-xl mod-button py-2 text-sm font-semibold disabled:opacity-40">
                Bayar nanti (jadi hutang)
              </button>
              <p className="text-xs text-muted mt-2 text-center">
                Hanya pemilik boleh tekan Dah bayar (selepas semak bank/e-wallet sendiri).
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2 mt-2">
              <button onClick={markPaid} disabled={busy} className="rounded-xl mod-button py-2 text-sm font-semibold disabled:opacity-40">
                Dah bayar (keluar resit)
              </button>
              <button onClick={sendForConfirm} disabled={busy} className="rounded-xl mod-button py-2 text-sm font-semibold disabled:opacity-40">
                Bayar nanti (jadi hutang)
              </button>
            </div>
          )}
          <p className="text-xs text-muted mt-2">Dah bayar: hanya tekan selepas semak aplikasi bank/e-wallet sendiri.</p>
        </div>
      )}
    </ModuleShell>
  );
}
