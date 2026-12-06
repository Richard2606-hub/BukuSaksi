"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useT } from "@/app/i18n-provider";
import { downscaleImage } from "@/lib/image";
import { toast } from "@/app/feedback";

export default function DuitNowQr({ initial, isOwner }: { initial: string | null; isOwner: boolean }) {
  const { t } = useT();
  const a = t.account;
  const router = useRouter();
  const [qr, setQr] = useState<string | null>(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  if (!isOwner && !qr) return null;

  async function onPick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setError("");
    setBusy(true);
    try {
      const dataUrl = await downscaleImage(file, 480);
      const res = await fetch("/api/shop", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ duitnow_qr_path: dataUrl }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(json.error ?? a.qrInvalid);
        return;
      }
      setQr(json.shop?.duitnow_qr_path ?? dataUrl);
      toast(a.qrSaved);
      router.refresh();
    } catch {
      setError(a.qrInvalid);
    } finally {
      setBusy(false);
    }
  }

  async function onRemove() {
    setError("");
    setBusy(true);
    try {
      const res = await fetch("/api/shop", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ duitnow_qr_path: null }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(json.error ?? a.qrInvalid);
        return;
      }
      setQr(null);
      toast(a.qrRemoved);
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-5 pt-4 border-t border-[var(--border)]">
      <p className="text-sm font-semibold">{a.qrTitle}</p>
      <p className="text-xs text-muted mt-0.5">{a.qrIntro}</p>
      {qr && (
        <div className="mt-3">
          {/* eslint-disable-next-line @next/next/no-img-element -- shop-uploaded data-URL QR */}
          <img src={qr} alt={a.qrAlt} className="w-40 h-40 object-contain rounded-lg border border-[var(--border)] bg-white p-1" />
        </div>
      )}
      {isOwner && (
        <div className="mt-3 flex flex-wrap gap-2">
          <label className="btn btn-secondary btn-inline text-sm cursor-pointer">
            {busy ? a.qrSaving : qr ? a.qrReplace : a.qrUpload}
            <input type="file" accept="image/*" onChange={onPick} disabled={busy} className="sr-only" />
          </label>
          {qr && (
            <button type="button" onClick={onRemove} disabled={busy} className="btn btn-quiet btn-inline text-sm">
              {a.qrRemove}
            </button>
          )}
        </div>
      )}
      {error && <p role="alert" className="mod-error-text text-sm mt-2">{error}</p>}
    </div>
  );
}
