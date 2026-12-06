"use client";

import Link from "next/link";
import { useState } from "react";
import { useT } from "@/app/i18n-provider";
import { switchShop } from "@/app/current-shop";

interface ShopItem { id: string; name: string; role: "owner" | "helper" }

// Every shop this person owns or helps in; tap one to work in it.
export default function ShopSwitcher({ shops, currentId, canCreate }: {
  shops: ShopItem[]; currentId: string; canCreate: boolean;
}) {
  const { t } = useT();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");

  async function choose(id: string) {
    setBusy(id); setError("");
    const res = await switchShop(id);
    if (!res.ok) {
      setBusy(null);
      return setError(res.error ?? t.account.switchFailed);
    }
    window.location.reload();
  }

  return (
    <div className="mt-6 pt-4 border-t border-[var(--border)]">
      <p className="text-sm text-muted mb-2">{t.account.myShops}</p>
      <ul className="space-y-2">
        {shops.map((s) => (
          <li key={s.id} className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border)] p-2.5">
            <span className="min-w-0">
              <span className="font-medium block truncate">{s.name}</span>
              <span className="text-xs text-muted">{s.role === "owner" ? t.common.owner : t.common.helper}</span>
            </span>
            {s.id === currentId ? (
              <span className="text-xs mod-success-text font-semibold shrink-0">{t.account.inUse}</span>
            ) : (
              <button
                onClick={() => choose(s.id)}
                disabled={busy !== null}
                className="btn btn-secondary btn-inline shrink-0 text-sm"
              >
                {busy === s.id ? "…" : t.account.useShop}
              </button>
            )}
          </li>
        ))}
      </ul>
      {error && <p role="alert" className="mod-error-text text-sm mt-2">{error}</p>}
      {canCreate && (
        <Link href="/setup" className="mod-link text-sm underline mt-3 inline-block">{t.account.newShop}</Link>
      )}
    </div>
  );
}
