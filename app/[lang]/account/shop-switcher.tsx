"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useT } from "@/app/i18n-provider";

interface ShopItem { id: string; name: string; role: "owner" | "helper" }

// Every shop this person owns or helps in; tap one to work in it.
export default function ShopSwitcher({ shops, currentId, canCreate }: {
  shops: ShopItem[]; currentId: string; canCreate: boolean;
}) {
  const { t } = useT();
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");

  async function choose(id: string) {
    setBusy(id); setError("");
    const res = await fetch("/api/shop/select", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ shop_id: id }),
    });
    setBusy(null);
    if (!res.ok) {
      const json = await res.json().catch(() => ({}));
      return setError(json.error ?? t.account.switchFailed);
    }
    router.refresh();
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
                className="shrink-0 rounded-xl mod-outline px-3 py-1.5 text-sm font-medium disabled:opacity-40"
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
