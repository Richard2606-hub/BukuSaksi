"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { HomeIcon } from "./home-icons";
import ThemeToggle from "./theme-toggle";
import LanguageSwitcher from "./language-switcher";
import { useT } from "./i18n-provider";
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

export function ModuleShell({ title, path, children, customer = false }: {
  title: string; path?: string; children: ReactNode; customer?: boolean;
}) {
  const { t } = useT();
  return (
    <div className="module-page">
      <header className="module-mast">
        <div className="module-bar">
          <Link className="module-brand" href="/"><HomeIcon name="book" />Buku Saksi</Link>
          <div className="module-tools">
            <LanguageSwitcher />
            <ThemeToggle inline />
            {!customer && (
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
      <main className={`module-content ${customer ? "customer-record" : ""}`}>
        <h1>{title}</h1>
        {children}
      </main>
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
