"use client";

import { ModuleShell } from "@/app/module-shell";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

interface MyShop { id: string; name: string; role: "owner" | "helper" }

// First sign-in of a new owner: name the shop, then start with an empty book.
// It can be skipped: someone who only helps in another person's shop waits on the
// home page until that owner adds their email.
// Someone who already belongs to a shop (e.g. an invited helper who landed here)
// is pointed back to that shop instead — creating a shop makes you its owner,
// which is not what a helper expects.
export default function SetupPage() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [myShops, setMyShops] = useState<MyShop[] | null>(null);

  useEffect(() => {
    let alive = true;
    fetch("/api/shop")
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (alive && json) setMyShops(json.shops ?? []);
      })
      .catch(() => {
        if (alive) setMyShops([]);
      });
    return () => { alive = false; };
  }, []);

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

  async function goToShop(id: string) {
    setBusy(true);
    await fetch("/api/shop/select", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ shop_id: id }),
    });
    router.push("/");
    router.refresh();
  }

  // Already a member of a shop: no need to create one.
  if (myShops && myShops.length > 0) {
    return (
      <ModuleShell title="Sediakan kedai anda" path="/setup">
        <div className="rounded-2xl surface border p-6">
          <p className="text-sm text-muted mb-4">
            Anda sudah ada kedai. Tidak perlu buka kedai baharu — teruskan ke kedai anda:
          </p>
          <ul className="space-y-2">
            {myShops.map((s) => (
              <li key={s.id}>
                <button
                  onClick={() => goToShop(s.id)}
                  disabled={busy}
                  className="w-full rounded-xl mod-button py-3 font-semibold disabled:opacity-40"
                >
                  {s.name} · {s.role === "owner" ? "Pemilik" : "Pembantu"}
                </button>
              </li>
            ))}
          </ul>
          {myShops.every((s) => s.role === "helper") && (
            <p className="text-xs text-muted mt-4">
              Anda dijemput sebagai pembantu. Jika anda juga mahu kedai sendiri, boleh buka kemudian di Akaun.
            </p>
          )}
        </div>
      </ModuleShell>
    );
  }

  return (
    <ModuleShell title="Sediakan kedai anda" path="/setup">
      <div className="rounded-2xl surface border p-6">
        <p className="text-sm text-muted mb-4">
          Kedai baharu bermula kosong. <b>Anda akan menjadi pemiliknya</b>, dan hanya anda serta pembantu
          yang anda tambah boleh melihatnya. Kalau anda dijemput sebagai pembantu, minta pemilik kedai
          tambah emel anda di halaman Akaun mereka.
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
        {!busy && (
          <div className="border-t border-[var(--border)] mt-5 pt-4 text-center">
            <Link href="/" className="mod-link font-semibold underline">Langkau dulu</Link>
            <p className="text-xs text-muted mt-1">
              Hanya mahu jadi pembantu? Langkau, kemudian minta pemilik kedai tambah emel anda.
            </p>
          </div>
        )}
      </div>
    </ModuleShell>
  );
}
