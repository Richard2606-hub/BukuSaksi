"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { sameShopName } from "@/lib/roles";
import { fmt } from "@/lib/i18n";
import { useT } from "@/app/i18n-provider";

// Owner only. Deletes the shop with everything in it; typing the name confirms it, since it can't be undone.
export default function DeleteShop({ name, hasRecords }: { name: string; hasRecords: boolean }) {
  const { t } = useT();
  const a = t.account;
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const matches = sameShopName(typed, name); // same rule the server checks

  async function remove() {
    setBusy(true); setError("");
    const res = await fetch("/api/shop", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ confirm_name: typed }),
    });
    if (res.ok) {
      // Stay busy while leaving; home switches to another shop, or to setup if none is left.
      router.push("/");
      router.refresh();
      return;
    }
    const json = await res.json().catch(() => ({}));
    setBusy(false);
    setError(json.error ?? a.deleteFailed);
  }

  return (
    <div className="mt-6 pt-4 border-t border-[var(--border)]">
      {!open ? (
        <button onClick={() => setOpen(true)} className="mod-error-text text-sm underline">
          {a.deleteShop}
        </button>
      ) : (
        <div className="mod-error rounded-xl border p-3">
          <p className="text-sm font-semibold mod-error-text">{fmt(a.deleteTitle, { name })}</p>
          <p className="text-sm text-muted mt-1">
            {hasRecords ? a.deleteBodyRecords : a.deleteBody}
          </p>
          <label htmlFor="confirm-shop-name" className="text-sm text-[var(--text)] block mt-3">
            {a.deleteType}
          </label>
          <input
            id="confirm-shop-name"
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            autoComplete="off"
            placeholder={name}
            className="mt-1 w-full rounded-xl border border-[var(--border)] p-2.5"
          />
          {error && <p role="alert" className="mod-error-text text-sm mt-2">{error}</p>}
          <div className="flex gap-2 mt-3">
            <button
              onClick={remove}
              disabled={!matches || busy}
              className="btn btn-danger flex-1"
            >
              {busy ? a.deleting : a.deleteConfirm}
            </button>
            <button
              onClick={() => { setOpen(false); setTyped(""); setError(""); }}
              disabled={busy}
              className="btn btn-secondary flex-1"
            >
              {t.common.cancel}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
