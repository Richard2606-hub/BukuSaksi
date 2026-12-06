"use client";

import { ModuleShell } from "@/app/module-shell";
import { bold, useT } from "@/app/i18n-provider";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { forgetShopInfo } from "@/app/current-shop";

interface MyShop { id: string; name: string; role: "owner" | "helper" }

// First sign-in of a new owner: name the shop, then start with an empty book.
// It can be skipped: someone who only helps in another person's shop waits on the
// home page until that owner adds their email.
// Someone who already belongs to a shop (e.g. an invited helper who landed here)
// is pointed back to that shop instead — creating a shop makes you its owner,
// which is not what a helper expects.
export default function SetupPage() {
  const { t } = useT();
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
    if (name.trim().length < 2) {
      setError(t.setup.nameTooShort);
      document.getElementById("shop-name")?.focus();
      return;
    }
    setBusy(true); setError("");
    const res = await fetch("/api/shop", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name }),
    });
    const json = await res.json().catch(() => ({}));
    if (res.ok) {
      // Stay busy until the home page has loaded, so a second tap can't create a second shop.
      forgetShopInfo();
      router.push("/");
      router.refresh();
      return;
    }
    setBusy(false);
    setError(json.error ?? t.common.errorRetry);
  }

  async function goToShop(id: string) {
    setBusy(true);
    await fetch("/api/shop/select", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ shop_id: id }),
    });
    forgetShopInfo();
    router.push("/");
    router.refresh();
  }

  // Already a member of a shop: no need to create one.
  if (myShops && myShops.length > 0) {
    return (
      <ModuleShell title={t.setup.title} path="/setup" noNav>
        <div className="rounded-2xl surface border p-6">
          <p className="text-sm text-muted mb-4">{t.setup.haveShop}</p>
          <ul className="space-y-2">
            {myShops.map((s) => (
              <li key={s.id}>
                <button
                  onClick={() => goToShop(s.id)}
                  disabled={busy}
                  className="btn btn-primary"
                >
                  {s.name} · {s.role === "owner" ? t.common.owner : t.common.helper}
                </button>
              </li>
            ))}
          </ul>
          {myShops.every((s) => s.role === "helper") && (
            <p className="text-xs text-muted mt-4">{t.setup.helperNote}</p>
          )}
        </div>
      </ModuleShell>
    );
  }

  return (
    <ModuleShell title={t.setup.title} path="/setup" noNav>
      <div className="rounded-2xl surface border p-6">
        <p className="text-sm text-muted mb-4">{bold(t.setup.intro)}</p>
        <label htmlFor="shop-name" className="text-sm text-[var(--text)]">{t.setup.shopName}</label>
        <input
          id="shop-name"
          value={name}
          onChange={(e) => { setName(e.target.value); setError(""); }}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? "shop-name-error" : undefined}
          onKeyDown={(e) => e.key === "Enter" && !busy && create()}
          placeholder={t.setup.shopNamePlaceholder}
          maxLength={60}
          autoComplete="organization"
          className="mt-1 w-full rounded-xl border border-[var(--border)] p-3 text-lg"
        />
        {error && <p id="shop-name-error" role="alert" className="mod-error-text text-sm mt-2">{error}</p>}
        <button onClick={create} disabled={busy} className="btn btn-primary mt-4">
          {busy ? t.setup.creating : t.setup.start}
        </button>
        <p className="text-xs text-muted mt-3">{t.setup.later}</p>
        {!busy && (
          <div className="border-t border-[var(--border)] mt-5 pt-4 text-center">
            <Link href="/" className="mod-link font-semibold underline">{t.setup.skip}</Link>
            <p className="text-xs text-muted mt-1">{t.setup.skipNote}</p>
          </div>
        )}
      </div>
    </ModuleShell>
  );
}
