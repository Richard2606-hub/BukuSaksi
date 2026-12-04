"use client";

import { useState } from "react";
import Link from "next/link";
import { downscaleImage } from "@/lib/image";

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
    if (res.status === 413) {
      setError("Foto terlalu besar untuk dihantar — cuba ambil gambar dengan jarak lebih dekat.");
      return;
    }
    if (res.ok && json.rows?.length) setRows(json.rows);
    else setError(json.error ?? "Tiada baris dikesan.");
  }

  async function saveAll() {
    if (!rows) return;
    setBusy(true);
    const res = await fetch("/api/entries", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "opening.import", rows }),
    });
    setBusy(false);
    if (res.ok) {
      setSaved(true);
      setRows(null);
    } else {
      setError("Gagal simpan.");
    }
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
    <main className="min-h-screen px-4 py-8 max-w-md sm:max-w-lg mx-auto pb-24">
      <div className="flex items-center gap-2 mb-4">
        <Link href="/" className="text-blue-400">← Utama</Link>
        <h1 className="text-xl font-bold">Import Buku</h1>
      </div>

      {saved && (
        <div className="mb-4 rounded-xl bg-emerald-900/30 border border-emerald-600 p-4 text-emerald-300 text-sm">
          ✅ Baki awal disimpan &quot;dari buku, belum disahkan&quot;. Pelanggan boleh sahkan melalui pautan WhatsApp.
        </div>
      )}

      <input type="file" accept="image/*" capture="environment" onChange={onFile} className="w-full text-sm" />
      {preview && <img src={preview} alt="buku 555" className="mt-3 rounded-xl max-h-64 object-cover" />}
      {preview && !rows && !saved && (
        <button onClick={readPage} disabled={busy} className="mt-3 w-full rounded-xl bg-blue-600 text-white py-3 font-semibold disabled:opacity-40">
          {busy ? "ILMU sedang baca…" : "Baca halaman"}
        </button>
      )}
      {error && <p className="mt-3 text-red-400 text-sm">{error}</p>}

      {rows && (
        <div className="mt-6">
          <p className="text-sm text-[var(--text)] mb-2">Semak dan betulkan — baris kurang yakin diserlahkan:</p>
          <ul className="space-y-3">
            {rows.map((row, idx) => (
              <li key={idx} className={`rounded-xl surface border p-3 ${row.confidence < 0.7 ? "border-amber-400 bg-amber-50" : "border-[var(--border)]"}`}>
                <div className="grid grid-cols-2 gap-2">
                  <input value={row.customer} onChange={(e) => editRow(idx, "customer", e.target.value)} className="rounded border border-[var(--border)] p-2 text-sm font-semibold" placeholder="nama" />
                  <input type="number" step="0.01" value={(row.amount_sen / 100).toFixed(2)} onChange={(e) => editRow(idx, "amount", e.target.value)} className="rounded border border-[var(--border)] p-2 text-sm" placeholder="RM" />
                  <input value={row.item} onChange={(e) => editRow(idx, "item", e.target.value)} className="col-span-2 rounded border border-[var(--border)] p-2 text-sm" placeholder="item" />
                </div>
                <p className="mt-1 text-xs text-muted">yakin: {(row.confidence * 100).toFixed(0)}% · {row.date_text}</p>
              </li>
            ))}
          </ul>
          <button onClick={saveAll} disabled={busy} className="mt-4 w-full rounded-xl bg-blue-600 text-white py-3 font-semibold disabled:opacity-40">
            Simpan sebagai baki awal
          </button>
        </div>
      )}
    </main>
  );
}
