"use client";

import { useEffect, useState } from "react";
import type { Quota, QuotaBucket } from "@/lib/limits";
import { fmt } from "@/lib/i18n";
import { useT } from "./i18n-provider";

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
  const { t } = useT();
  if (!quota) return null;
  const q = t.quotaNote;
  const label = q.labels[quota.bucket];
  if (quota.exhausted) {
    return (
      <div role="status" className="mod-warning rounded-xl border p-3 text-sm my-3">
        <p className="font-semibold mod-warning-text">{fmt(q.exhausted, { label, limit: quota.limit })}</p>
        <p className="text-muted mt-1">{q.whenOut[quota.bucket]} {q.resets}</p>
      </div>
    );
  }
  if (quota.low) {
    return (
      <div role="status" className="mod-warning rounded-xl border p-3 text-sm my-3">
        <p className="font-semibold mod-warning-text">{fmt(q.low, { count: quota.remaining, label })}</p>
        <p className="text-muted mt-1">{fmt(q.dailyLimit, { limit: quota.limit })}</p>
      </div>
    );
  }
  if (!always) return null;
  const used = fmt(q.used, { label, used: quota.used, limit: quota.limit });
  return <p className="text-xs text-muted my-2">{used[0].toUpperCase() + used.slice(1)}</p>;
}
