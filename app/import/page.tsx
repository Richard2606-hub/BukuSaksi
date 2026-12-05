"use client";

import { ModuleShell, PhotoPicker } from "@/app/module-shell";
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
  include?: boolean;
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
    const res = await fetch("/api/ocr", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ image_base64: preview.split(",")[1], kind: "page" }),
    });
    const json = await res.json();
    setBusy(false);
    setQuota(json.quota);
    if (res.status === 413) {
      setError("Foto terlalu besar untuk dihantar — cuba ambil gambar dengan jarak lebih dekat.");
      return;
    }
    if (res.ok && json.rows?.length) {
      setRows((json.rows as Row[]).map((r) => ({ ...r, include: !r.paid })));
    }
    else setError(json.error ?? "Tiada baris dikesan.");
  }

  async function saveAll() {
    if (!rows) return;
    const toSave = rows.filter((r) => r.include !== false);
    if (toSave.length === 0) {
      setError("Tiada baris dipilih untuk disimpan.");
      return;
    }
    setBusy(true); setError("");
    const res = await fetch("/api/entries", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "opening.import", rows: toSave }),
    });
    const json = await res.json().catch(() => ({}));
    setBusy(false);
    if (res.ok) {
      setSaved(true);
      setRows(null);
    } else {
      setError(json.error ?? "Gagal simpan.");
    }
  }

  function toggleInclude(idx: number) {
    if (!rows) return;
    const next = [...rows];
    next[idx] = { ...next[idx], include: next[idx].include === false };
    setRows(next);
  }

  function editRow(idx: number, field: "customer" | "item" | "amount", value: string) {
    if (!rows) return;
    const next = [...rows];
    if (field === "customer") next[idx].customer = value;
    if (field === "item") next[idx].item = value;
    if (field === "amount") next[idx].amount_sen = Math.round(parseFloat(value) * 100) || 0;
    setRows(next);
  }

  return (
    <ModuleShell title="Import Buku" path="/import">

      {saved && (
        <div className="mb-4 rounded-xl mod-success border border-emerald-600 p-4 mod-success-text text-sm">
          Baki awal disimpan &quot;dari buku, belum disahkan&quot;. Pelanggan boleh sahkan melalui pautan WhatsApp.
        </div>
      )}

      <div className="photo-review">
        <div className="photo-source">
          <PhotoPicker label={preview ? "Tukar foto" : "Ambil foto halaman buku"} onChange={onFile} />
          {/* eslint-disable-next-line @next/next/no-img-element */}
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
                <li key={idx} className={`rounded-xl surface border p-3 ${row.include === false ? "opacity-55" : ""} ${row.confidence < 0.7 ? "border-amber-400 mod-warning" : "border-[var(--border)]"}`}>
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <div className="flex items-center gap-2 flex-wrap">
                      {row.confidence < 0.7 && <span className="mod-warning-text text-xs font-medium">Semak bacaan baris ini</span>}
                      {row.paid && <span className="mod-success mod-success-text text-xs rounded px-1.5 py-0.5">Ditanda sudah bayar</span>}
                    </div>
                    <button
                      type="button"
                      onClick={() => toggleInclude(idx)}
                      className="text-xs underline mod-link"
                    >
                      {row.include === false ? "Sertakan" : "Langkau"}
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <input value={row.customer} onChange={(e) => editRow(idx, "customer", e.target.value)} className="rounded border border-[var(--border)] p-2 text-sm font-semibold" placeholder="nama" />
                    <input type="number" step="0.01" value={(row.amount_sen / 100).toFixed(2)} onChange={(e) => editRow(idx, "amount", e.target.value)} className="rounded border border-[var(--border)] p-2 text-sm" placeholder="RM" />
                    <input value={row.item} onChange={(e) => editRow(idx, "item", e.target.value)} className="col-span-2 rounded border border-[var(--border)] p-2 text-sm" placeholder="item" />
                  </div>
                  <p className="mt-1 text-xs text-muted">yakin: {(row.confidence * 100).toFixed(0)}% · {row.date_text}</p>
                </li>
              ))}
            </ul>
            <button onClick={saveAll} disabled={busy || !rows.some((r) => r.include !== false)} className="mt-4 w-full rounded-xl mod-button py-3 font-semibold disabled:opacity-40">
              Simpan sebagai baki awal ({rows.filter((r) => r.include !== false).length})
            </button>
          </div>
        )}
      </div>
    </ModuleShell>
  );
}
