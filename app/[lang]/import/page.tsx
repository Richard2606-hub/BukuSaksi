"use client";

import { fmt } from "@/lib/i18n";
import { useT } from "@/app/i18n-provider";
import { ModuleShell, PhotoPicker } from "@/app/module-shell";
import { PriceInput } from "@/app/price-input";
import { useState } from "react";
import Link from "next/link";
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
  // Which row the model read, so the server can tell what the owner changed (M9 accuracy).
  ai_index: number;
}

export default function ImportPage() {
  const { t } = useT();
  const m = t.importBook;
  const [preview, setPreview] = useState<string | null>(null);
  const [quota, setQuota] = useQuota("photo");
  const [rows, setRows] = useState<Row[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const [importId, setImportId] = useState<string | null>(null);

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError("");
    try {
      setPreview(await downscaleImage(file));
      setRows(null);
      setSaved(false);
    } catch {
      setError(t.bill.imageFailed);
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
        setError(t.bill.tooBig);
        return;
      }
      const json = await res.json().catch(() => ({}));
      setQuota(json.quota);
      // A line marked paid in the book is not an outstanding balance: skipped unless the owner includes it.
      if (res.ok && json.rows?.length) {
        setRows((json.rows as Row[]).map((r, i) => ({ ...r, include: !r.paid, ai_index: i })));
        setImportId(typeof json.import_id === "string" ? json.import_id : null);
      }
      else setError(json.error ?? m.noRows);
    } catch {
      setError(m.sendFailed);
    } finally {
      setBusy(false);
    }
  }

  async function saveAll() {
    if (!rows) return;
    const chosen = rows.filter((r) => r.include !== false);
    if (!chosen.length) {
      setError(m.noneChosen);
      return;
    }
    setBusy(true); setError("");
    try {
      const res = await fetch("/api/entries", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "opening.import", rows: chosen, import_id: importId }),
      });
      if (res.ok) {
        setSaved(true);
        setRows(null);
      } else {
        setError((await res.json().catch(() => ({}))).error ?? m.saveFailed);
      }
    } catch {
      setError(m.saveFailed);
    } finally {
      setBusy(false);
    }
  }

  function editRow(idx: number, patch: Partial<Row>) {
    setRows((prev) => prev && prev.map((r, i) => (i === idx ? { ...r, ...patch } : r)));
  }

  return (
    <ModuleShell title={t.nav.import} path="/import">

      {saved && (
        <div role="status" className="mb-4 rounded-xl mod-success border p-4 mod-success-text text-sm">
          {m.saved}
        </div>
      )}

      <div className="photo-review">
        <div className="photo-source">
          {/* First visit: say what the photo turns into (audit N9). */}
          {!preview && !saved && <p className="text-sm text-muted mb-3">{m.intro}</p>}
          <PhotoPicker label={preview ? m.changePhoto : m.takePhoto} onChange={onFile} />
          {/* eslint-disable-next-line @next/next/no-img-element -- local data-URL preview, nothing to optimise */}
          {preview && <img src={preview} alt={m.photoAlt} className="mt-3 rounded-xl max-h-64 object-cover" />}
          <QuotaNote quota={quota} always />
          {preview && !rows && !saved && (
            <button onClick={readPage} disabled={busy} className="btn btn-primary mt-3">
              {busy ? t.bill.reading : m.read}
            </button>
          )}
          {error && <p role="alert" className="mt-3 mod-error-text text-sm">{error}</p>}
          {/* No dead end when the photo can't be read: balances can be typed one by one (audit F18). */}
          {error && !rows && !saved && <Link href="/add-debt" className="mod-link text-sm underline mt-2 inline-block">{m.manual}</Link>}

        </div>
        {rows && (
          <div className="review-fields">
            <p className="text-sm text-[var(--text)] mb-2">{m.review}</p>
            <ul className="space-y-3">
              {rows.map((row, idx) => (
                <li key={idx} className={`rounded-xl surface border p-3 ${row.include === false ? "opacity-60" : ""} ${row.confidence < 0.7 ? "mod-warning" : ""}`}>
                  <div className="flex items-start justify-between gap-2 mb-2">
                    <div className="text-sm">
                      {row.confidence < 0.7 && <p className="mod-warning-text">{m.lowConfidence}</p>}
                      {row.paid && <p className="text-muted">{m.paidInBook}</p>}
                    </div>
                    <button type="button" onClick={() => editRow(idx, { include: row.include === false })} className="btn btn-quiet btn-inline text-sm shrink-0">
                      {row.include === false ? m.include : m.skip}
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <label className="field-label">
                      {t.common.customerName}
                      <input value={row.customer} onChange={(e) => editRow(idx, { customer: e.target.value })} className="rounded border border-[var(--border)] p-2 text-sm font-semibold" placeholder={m.namePlaceholder} />
                    </label>
                    <label className="field-label">
                      {m.amount}
                      <PriceInput label={m.amount} value={row.amount_sen} onChange={(sen) => editRow(idx, { amount_sen: sen })} />
                    </label>
                    <label className="field-label col-span-2">
                      {m.item}
                      <input value={row.item} onChange={(e) => editRow(idx, { item: e.target.value })} className="rounded border border-[var(--border)] p-2 text-sm" />
                    </label>
                  </div>
                  <p className="mt-1 text-xs text-muted">
                    {fmt(row.date_text ? m.confidenceDate : m.confidence, { pct: (row.confidence * 100).toFixed(0), date: row.date_text })}
                  </p>
                </li>
              ))}
            </ul>
            <button onClick={saveAll} disabled={busy} className="btn btn-primary mt-4">
              {fmt(m.save, { count: rows.filter((r) => r.include !== false).length })}
            </button>
          </div>
        )}
      </div>
    </ModuleShell>
  );
}
