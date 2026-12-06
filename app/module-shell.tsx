"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { HomeIcon } from "./home-icons";
import ThemeToggle from "./theme-toggle";
import LanguageSwitcher from "./language-switcher";
import { useT } from "./i18n-provider";
import { Sheet } from "./sheet";
import { Toaster } from "./feedback";
import { ShopBar } from "./shop-bar";
import "./module.css";

const links = [
  ["/snap-bill", "snapBill", "camera"],
  ["/add-debt", "addDebt", "pen"],
  ["/reminders", "reminders", "bell"],
  ["/customers", "customers", "people"],
  ["/import", "import", "import"],
  ["/ukur", "ukur", "chart"],
  ["/account", "account", "person"],
  ["/about", "about", "book"],
] as const;

// Phone bottom bar (plan F2): the daily jobs one tap away; the rest sit under "Lagi".
const tabs = [
  ["/", "home", "book"],
  ["/add-debt", "tabDebt", "pen"],
  ["/snap-bill", "tabBill", "camera"],
  ["/customers", "customers", "people"],
] as const;
const moreLinks = links.filter(([href]) => !tabs.some(([tab]) => tab === href));

// customer: the customer's own page. noNav: sign-in and setup, where shop links only loop back (audit F10).
export function ModuleShell({ title, path, children, customer = false, noNav = false }: {
  title: string; path?: string; children: ReactNode; customer?: boolean; noNav?: boolean;
}) {
  const { t } = useT();
  const nav = !customer && !noNav;
  // The shop bar sits on the shop's own pages, not on the public About and Privacy pages.
  const shopBar = nav && path !== "/about" && path !== "/privacy";
  const [moreOpen, setMoreOpen] = useState(false);
  const inMore = moreLinks.some(([href]) => href === path);
  return (
    <div className="module-page">
      <header className="module-mast">
        <div className="module-bar">
          {/* A customer has nothing at the owner's home but "Log masuk": plain text for them (audit N11). */}
          {customer
            ? <span className="module-brand"><HomeIcon name="book" />Buku Saksi</span>
            : <Link className="module-brand" href="/"><HomeIcon name="book" />Buku Saksi</Link>}
          <div className="module-tools">
            <LanguageSwitcher />
            <ThemeToggle inline />
            {nav && (
              <details className="module-menu">
                <summary aria-label={t.nav.shopMenu}><span aria-hidden="true">☰</span><span>{t.nav.menu}</span></summary>
                <nav aria-label={t.nav.shopMenu}>
                  <Link href="/"><HomeIcon name="book" />{t.nav.home}</Link>
                  {links.map(([href, key, icon]) => (
                    <Link key={href} href={href} aria-current={href === path ? "page" : undefined}>
                      <HomeIcon name={icon} />{t.nav[key]}
                    </Link>
                  ))}
                </nav>
              </details>
            )}
          </div>
        </div>
      </header>
      {shopBar && <ShopBar />}
      <main className={`module-content ${customer ? "customer-record" : ""}`}>
        <h1>{title}</h1>
        {children}
      </main>
      {nav && (
        <>
          <nav className="bottom-bar" aria-label={t.nav.shopMenu}>
            {tabs.map(([href, key, icon]) => (
              <Link key={href} href={href} aria-current={href === path ? "page" : undefined}>
                <HomeIcon name={icon} /><span>{t.nav[key]}</span>
              </Link>
            ))}
            <button type="button" onClick={() => setMoreOpen(true)} aria-haspopup="dialog" data-current={inMore || undefined}>
              <HomeIcon name="more" /><span>{t.nav.more}</span>
            </button>
          </nav>
          <Sheet open={moreOpen} onClose={() => setMoreOpen(false)} title={t.nav.more}>
            <nav className="more-links" aria-label={t.nav.more}>
              {moreLinks.map(([href, key, icon]) => (
                <Link key={href} href={href} aria-current={href === path ? "page" : undefined} onClick={() => setMoreOpen(false)}>
                  <HomeIcon name={icon} />{t.nav[key]}
                </Link>
              ))}
            </nav>
          </Sheet>
        </>
      )}
      <Toaster />
    </div>
  );
}

export function PhotoPicker({ label, onChange, multiple }: {
  label: string; onChange: React.ChangeEventHandler<HTMLInputElement>; multiple?: boolean;
}) {
  return (
    <label className="photo-picker">
      <HomeIcon name="camera" /><span>{label}</span>
      <input type="file" accept="image/*" capture="environment" multiple={multiple} onChange={onChange} />
    </label>
  );
}
