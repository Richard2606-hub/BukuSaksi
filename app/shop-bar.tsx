"use client";

import { useEffect, useRef, useState } from "react";
import { useT } from "./i18n-provider";
import { HomeIcon } from "./home-icons";
import { lastShopInfo, loadShopInfo, switchShop, type ShopInfo } from "./current-shop";

// Shows, on every shop page, which shop the person is working in and their role there.
// Someone in more than one shop switches right here; the page then reloads for that shop.
export function ShopBar() {
  const { t } = useT();
  const [info, setInfo] = useState<ShopInfo | null | undefined>(() => lastShopInfo() ?? undefined);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");
  const wrap = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let alive = true;
    loadShopInfo().then((next) => { if (alive) setInfo(next); });
    return () => { alive = false; };
  }, []);

  // Close the list on a tap outside it or on Escape.
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => { if (!wrap.current?.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  // Still loading: keep the bar's height so the page doesn't jump when it fills in.
  if (info === undefined) return <div className="shop-bar" aria-hidden="true" />;
  const current = info?.shops.find((s) => s.id === info.current_id);
  if (!info || !current) return null;
  const others = info.shops.length > 1;

  async function choose(id: string) {
    if (id === info?.current_id) return setOpen(false);
    setBusy(id); setError("");
    const res = await switchShop(id);
    if (!res.ok) {
      setBusy(null);
      return setError(res.error ?? t.account.switchFailed);
    }
    window.location.reload();
  }

  return (
    <div className="shop-bar" role="region" aria-label={t.shopBar.region}>
      <div className="shop-bar-inner" ref={wrap}>
        <HomeIcon name="shop" />
        <span className="shop-bar-name">{current.name}</span>
        <span className="shop-bar-role">· {current.role === "owner" ? t.common.owner : t.common.helper}</span>
        {others && (
          <button
            type="button"
            className="shop-bar-switch"
            aria-expanded={open}
            aria-controls="shop-bar-list"
            onClick={() => setOpen((o) => !o)}
          >
            {busy ? t.shopBar.switching : t.shopBar.switch} <span aria-hidden="true">▾</span>
          </button>
        )}
        {others && open && (
          <div id="shop-bar-list" className="shop-bar-list" role="group" aria-label={t.shopBar.choose}>
            {info.shops.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => choose(s.id)}
                disabled={busy !== null}
                aria-current={s.id === info.current_id ? "true" : undefined}
              >
                <span className="shop-bar-list-name">{s.name}</span>
                <span className="shop-bar-list-role">
                  {s.role === "owner" ? t.common.owner : t.common.helper}
                  {s.id === info.current_id && <> · {t.account.inUse}</>}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>
      {error && <p role="alert" className="shop-bar-error mod-error-text">{error}</p>}
    </div>
  );
}
