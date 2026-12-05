"use client";

import { useEffect, useState } from "react";
import type { Quota, QuotaBucket } from "@/lib/limits";

const LABEL: Record<QuotaBucket, string> = {
  photo: "bacaan foto",
  line: "catatan ILMU",
  reminder: "draf peringatan",
};

const WHEN_OUT: Record<QuotaBucket, string> = {
  photo: "Taip item secara manual, atau cuba lagi esok.",
  line: "Catat hutang masih boleh guna format asas: Nama 2 roti 8.50",
  reminder: "Peringatan masih boleh guna templat asas.",
};

// Today's ILMU allowance, fetched once when a page opens.
export function useQuota(bucket: QuotaBucket): [Quota | null, (q: Quota | undefined) => void] {
  const [quota, setQuota] = useState<Quota | null>(null);
  useEffect(() => {
    let alive = true;
    fetch("/api/quota")
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => { if (alive && j?.quotas?.[bucket]) setQuota(j.quotas[bucket]); })
      .catch(() => {});
    return () => { alive = false; };
  }, [bucket]);
  // API responses carry the quota after each ILMU call, so the note stays current.
  return [quota, (q) => { if (q) setQuota(q); }];
}

// Heads-up when 20% or less is left, and a clear notice once it runs out.
// With `always`, also shows the plain count (used on the photo pages).
export function QuotaNote({ quota, always = false }: { quota: Quota | null; always?: boolean }) {
  if (!quota) return null;
  const label = LABEL[quota.bucket];
  if (quota.exhausted) {
    return (
      <div role="status" className="mod-warning rounded-xl border p-3 text-sm my-3">
        <p className="font-semibold mod-warning-text">Had {label} ILMU hari ini sudah habis ({quota.limit}/{quota.limit}).</p>
        <p className="text-muted mt-1">{WHEN_OUT[quota.bucket]} Had diset semula pada 12 tengah malam.</p>
      </div>
    );
  }
  if (quota.low) {
    return (
      <div role="status" className="mod-warning rounded-xl border p-3 text-sm my-3">
        <p className="font-semibold mod-warning-text">Tinggal {quota.remaining} {label} ILMU hari ini.</p>
        <p className="text-muted mt-1">Had harian kedai: {quota.limit}. Diset semula pada 12 tengah malam.</p>
      </div>
    );
  }
  if (!always) return null;
  return (
    <p className="text-xs text-muted my-2">
      {label[0].toUpperCase() + label.slice(1)} ILMU hari ini: {quota.used}/{quota.limit}
    </p>
  );
}
