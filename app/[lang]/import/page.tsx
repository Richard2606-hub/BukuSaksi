"use client";

import { ModuleShell, PhotoPicker } from "@/app/module-shell";
import { PriceInput } from "@/app/price-input";
import { useState } from "react";
import { downscaleImage } from "@/lib/image";
import { QuotaNote, useQuota } from "@/app/quota-note";

interface Row {
  customer: string;
  item: string;
  amount_sen: number;
  date_text: string;
  paid: boolean;
  confidence: number;
}

export default function ImportPage() {
  const [preview, setPreview] = useState<string | null>(null);
  const [quota, setQuota] = useQuota("photo");
  const [rows, setRows] = useState<Row[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError("");
    try {
      setPreview(await downscaleImage(file));
      setRows(null);
      setSaved(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal baca imej.");
    }
  }

  async function readPage() {
    if (!preview) return;
    setBusy(true); setError(""); setRows(null);
    try {
      const res = await fetch("/api/ocr", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ image_base64: preview.split(",")[1], kind: "page" }),
      });
      // The host's 413 page is not JSON, so check it before parsing.
      if (res.status === 413) {
        setError("Foto terlalu besar untuk dihantar — cuba ambil gambar dengan jarak lebih dekat.");
        return;
      }
      const json = await res.json().catch(() => ({}));
      setQuota(json.quota);
      if (res.ok && json.rows?.length) setRows(json.rows);
      else setError(json.error ?? "Tiada baris dikesan.");
    } catch {
      setError("Gagal hantar foto. Semak sambungan internet.");
    } finally {
      setBusy(false);
    }
  }

  async function saveAll() {
    if (!rows) return;
    // A line marked paid in the book is not an outstanding balance.
    const unpaid = rows.filter((r) => !r.paid);
    if (!unpaid.length) {
      setError("Semua baris sudah dibayar — tiada baki untuk disimpan.");
      return;
    }
    setBusy(true); setError("");
    try {
      const res = await fetch("/api/entries", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "opening.import", rows: unpaid }),
      });
      if (res.ok) {
        setSaved(true);
        setRows(null);
      } else {
        setError((await res.json().catch(() => ({}))).error ?? "Gagal simpan.");
      }
    } catch {
      setError("Gagal simpan. Semak sambungan internet.");
    } finally {
      setBusy(false);
    }
  }

  function editRow(idx: number, patch: Partial<Row>) {
    setRows((prev) => prev && prev.map((r, i) => (i === idx ? { ...r, ...patch } : r)));
  }

  return (
    <ModuleShell title="Import Buku" path="/import">

      {saved && (
        <div className="mb-4 rounded-xl mod-success border p-4 mod-success-text text-sm">
          Baki awal disimpan &quot;dari buku, belum disahkan&quot;. Pelanggan boleh sahkan melalui pautan WhatsApp.
        </div>
      )}

      <div className="photo-review">
        <div className="photo-source">
          <PhotoPicker label={preview ? "Tukar foto" : "Ambil foto halaman buku"} onChange={onFile} />
          {/* eslint-disable-next-line @next/next/no-img-element -- local data-URL preview, nothing to optimise */}
          {preview && <img src={preview} alt="buku 555" className="mt-3 rounded-xl max-h-64 object-cover" />}
          <QuotaNote quota={quota} always />
          {preview && !rows && !saved && (
            <button onClick={readPage} disabled={busy} className="mt-3 w-full rounded-xl mod-button py-3 font-semibold disabled:opacity-40">
              {busy ? "ILMU sedang baca…" : "Baca halaman"}
            </button>
          )}
          {error && <p className="mt-3 mod-error-text text-sm">{error}</p>}

        </div>
        {rows && (
          <div className="review-fields">
            <p className="text-sm text-[var(--text)] mb-2">Semak dan betulkan — baris kurang yakin diserlahkan:</p>
            <ul className="space-y-3">
              {rows.map((row, idx) => (
                <li key={idx} className={`rounded-xl surface border p-3 ${row.confidence < 0.7 ? "mod-warning" : ""}`}>
                  {row.confidence < 0.7 && <p className="mod-warning-text text-sm mb-2">Semak bacaan baris ini</p>}
                  {row.paid && <p className="text-muted text-sm mb-2">Dah bayar dalam buku — tidak disimpan sebagai baki</p>}
                  <div className="grid grid-cols-2 gap-2">
                    <input aria-label="Nama pelanggan" value={row.customer} onChange={(e) => editRow(idx, { customer: e.target.value })} className="rounded border border-[var(--border)] p-2 text-sm font-semibold" placeholder="nama" />
                    <PriceInput label="Jumlah (RM)" value={row.amount_sen} onChange={(sen) => editRow(idx, { amount_sen: sen })} />
                    <input aria-label="Item" value={row.item} onChange={(e) => editRow(idx, { item: e.target.value })} className="col-span-2 rounded border border-[var(--border)] p-2 text-sm" placeholder="item" />
                  </div>
                  <p className="mt-1 text-xs text-muted">Keyakinan bacaan {(row.confidence * 100).toFixed(0)}%{row.date_text ? `, tarikh ${row.date_text}` : ""}</p>
                </li>
              ))}
            </ul>
            <button onClick={saveAll} disabled={busy} className="mt-4 w-full rounded-xl mod-button py-3 font-semibold disabled:opacity-40">
              Simpan sebagai baki awal
            </button>
          </div>
        )}
      </div>
    </ModuleShell>
  );
}
