"use client";

import { ModuleShell } from "@/app/module-shell";
import { useRouter } from "next/navigation";
import { useState } from "react";

// First sign-in of a new owner (option B): name the shop, then start with an empty book.
export default function SetupPage() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function create() {
    setBusy(true); setError("");
    const res = await fetch("/api/shop", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name }),
    });
    const json = await res.json().catch(() => ({}));
    if (res.ok) {
      // Stay busy until the home page has loaded, so a second tap can't create a second shop.
      router.push("/");
      router.refresh();
      return;
    }
    setBusy(false);
    setError(json.error ?? "Ralat. Cuba lagi.");
  }

  return (
    <ModuleShell title="Sediakan kedai anda" path="/setup">
      <div className="rounded-2xl surface border p-6">
        <p className="text-sm text-muted mb-4">
          Kedai baharu bermula kosong. Anda pemiliknya, dan hanya anda serta pembantu yang anda tambah boleh melihatnya.
        </p>
        <label htmlFor="shop-name" className="text-sm text-[var(--text)]">Nama kedai</label>
        <input
          id="shop-name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && name.trim().length >= 2 && !busy && create()}
          placeholder="cth: Kedai Runcit Pak Mat"
          maxLength={60}
          autoComplete="organization"
          className="mt-1 w-full rounded-xl border border-[var(--border)] p-3 text-lg"
        />
        {error && <p className="mod-error-text text-sm mt-2">{error}</p>}
        <button
          onClick={create}
          disabled={name.trim().length < 2 || busy}
          className="mt-4 w-full rounded-xl mod-button py-3 font-semibold disabled:opacity-40"
        >
          {busy ? "Menyediakan…" : "Mula guna Buku Saksi"}
        </button>
        <p className="text-xs text-muted mt-3">
          Anda boleh tukar nama kedai, tambah pembantu dan tukar antara kedai di Akaun.
        </p>
      </div>
    </ModuleShell>
  );
}
