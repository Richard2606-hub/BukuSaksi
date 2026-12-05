"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

const norm = (s: string) => s.replace(/\s+/g, " ").trim().toLowerCase();

// Owner only, and only for an empty shop. Typing the name confirms it, since it can't be undone.
export default function DeleteShop({ name }: { name: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const matches = norm(typed) === norm(name);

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
    setError(json.error ?? "Gagal padam kedai.");
  }

  return (
    <div className="mt-6 pt-4 border-t border-[var(--border)]">
      {!open ? (
        <button onClick={() => setOpen(true)} className="mod-error-text text-sm underline">
          Padam kedai ini
        </button>
      ) : (
        <div className="mod-error rounded-xl border p-3">
          <p className="text-sm font-semibold mod-error-text">Padam &ldquo;{name}&rdquo;?</p>
          <p className="text-sm text-muted mt-1">
            Kedai ini kosong. Ia akan dipadam bersama senarai pembantunya, dan tidak boleh dikembalikan.
          </p>
          <label htmlFor="confirm-shop-name" className="text-sm text-[var(--text)] block mt-3">
            Taip nama kedai untuk sahkan
          </label>
          <input
            id="confirm-shop-name"
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            autoComplete="off"
            placeholder={name}
            className="mt-1 w-full rounded-xl border border-[var(--border)] p-2.5"
          />
          {error && <p className="mod-error-text text-sm mt-2">{error}</p>}
          <div className="flex gap-2 mt-3">
            <button
              onClick={remove}
              disabled={!matches || busy}
              className="flex-1 rounded-xl mod-danger-button py-2 font-medium disabled:opacity-40"
            >
              {busy ? "Memadam…" : "Padam kedai"}
            </button>
            <button
              onClick={() => { setOpen(false); setTyped(""); setError(""); }}
              disabled={busy}
              className="flex-1 rounded-xl mod-outline py-2 font-medium"
            >
              Batal
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
