"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useT } from "@/app/i18n-provider";

// Owner-only: change the shop name shown to customers on their link.
export default function RenameShop({ current }: { current: string }) {
  const { t } = useT();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(current);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function save() {
    // Say what's needed instead of a silently disabled button (audit F23).
    if (name.trim().length < 2) return setError(t.setup.nameTooShort);
    setBusy(true); setError("");
    const res = await fetch("/api/shop", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name }),
    });
    const json = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) return setError(json.error ?? t.common.errorRetry);
    setOpen(false);
    router.refresh();
  }

  if (!open) {
    return (
      <p className="flex flex-wrap items-baseline gap-x-3">
        <span className="text-xl font-bold">{current}</span>
        <button onClick={() => setOpen(true)} className="mod-link text-sm underline">
          {t.account.rename}
        </button>
      </p>
    );
  }

  return (
    <div>
      <label htmlFor="rename-shop" className="field-label mb-1">{t.account.newName}</label>
      <input
        id="rename-shop"
        autoFocus
        value={name}
        onChange={(e) => { setName(e.target.value); setError(""); }}
        onKeyDown={(e) => e.key === "Enter" && !busy && save()}
        maxLength={60}
        className="w-full rounded-xl border border-[var(--border)] px-2.5 py-1 text-xl font-bold"
      />
      {error && <p role="alert" className="mod-error-text text-sm mt-1">{error}</p>}
      <div className="flex gap-2 mt-2">
        <button
          onClick={save}
          disabled={busy}
          className="flex-1 rounded-xl mod-button py-2 font-medium disabled:opacity-40"
        >
          {busy ? t.common.saving : t.common.save}
        </button>
        <button
          onClick={() => { setOpen(false); setName(current); setError(""); }}
          className="flex-1 rounded-xl mod-outline py-2 font-medium"
        >
          {t.common.cancel}
        </button>
      </div>
    </div>
  );
}
