import Link from "next/link";
import type { ReactNode } from "react";
import { useState } from "react";
import { HomeIcon } from "./home-icons";
import ThemeToggle from "./theme-toggle";
import "./module.css";

const links = [
  ["/snap-bill", "Bil Kilat", "camera"],
  ["/add-debt", "Catat hutang", "pen"],
  ["/reminders", "Peringatan", "bell"],
  ["/customers", "Pelanggan", "people"],
  ["/import", "Import Buku", "import"],
  ["/ukur", "Ukur", "chart"],
  ["/account", "Akaun", "person"],
  ["/about", "Tentang", "book"],
] as const;

export function ModuleShell({ title, path, children, customer = false }: {
  title: string; path?: string; children: ReactNode; customer?: boolean;
}) {
  return (
    <div className="module-page">
      <header className="module-mast">
        <div className="module-bar">
          <Link className="module-brand" href="/"><HomeIcon name="book" />Buku Saksi</Link>
          <div className="module-tools">
            <ThemeToggle inline />
            {!customer && (
              <details className="module-menu">
                <summary aria-label="Menu kedai"><span aria-hidden="true">☰</span><span>Menu</span></summary>
                <nav aria-label="Menu kedai">
                  <Link href="/"><HomeIcon name="book" />Utama</Link>
                  {links.map(([href, label, icon]) => (
                    <Link key={href} href={href} aria-current={href === path ? "page" : undefined}>
                      <HomeIcon name={icon} />{label}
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

// Price field you can type into directly: shows the raw text while focused so a
// trailing "." survives, and the 2-decimal RM value otherwise.
export function PriceInput({ value, onChange }: {
  value: number; onChange: (sen: number) => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <input
      aria-label="Harga seunit (RM)"
      type="text"
      inputMode="decimal"
      value={draft ?? (value / 100).toFixed(2)}
      onFocus={() => setDraft((value / 100).toFixed(2))}
      onBlur={() => setDraft(null)}
      onChange={(e) => {
        const raw = e.target.value;
        if (/^\d{0,7}(\.\d{0,2})?$/.test(raw)) setDraft(raw);
        const sen = Math.max(0, Math.round(parseFloat(raw) * 100) || 0);
        onChange(sen);
      }}
      className="rounded border border-[var(--border)] p-2 text-sm"
    />
  );
}

