import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getMyShops, getOwner, getShopContext } from "@/lib/auth";
import { getT } from "@/lib/i18n-server";
import type { Dict } from "@/lib/dictionaries/ms";
import AccountLink from "@/app/account-link";
import ThemeToggle from "@/app/theme-toggle";
import LanguageSwitcher from "@/app/language-switcher";
import { HomeIcon } from "@/app/home-icons";
import "@/app/home.css";

const actions = [
  { href: "/snap-bill", key: "snapBill", icon: "camera" },
  { href: "/add-debt", key: "addDebt", icon: "pen" },
  { href: "/reminders", key: "reminders", icon: "bell" },
] as const;

const shortcuts = [
  { href: "/customers", key: "customers", icon: "people" },
  { href: "/import", key: "import", icon: "import" },
  { href: "/ukur", key: "ukur", icon: "chart" },
  { href: "/account", key: "account", icon: "person" },
] as const;

interface CurrentShop { name: string; role: "owner" | "helper"; count: number }

function LedgerHome({ t, email, shop }: { t: Dict; email?: string; shop?: CurrentShop }) {
  return (
    <div className={email ? "ledger owner" : "ledger"}>
      <header className="ledger-header">
        <div className="ledger-wrap ledger-bar">
          <Link href="/" className="ledger-brand"><HomeIcon name="book" />Buku Saksi</Link>
          <nav aria-label={t.home.mainNav} className="ledger-tools">
            <Link className="about-link" href="/about">{t.nav.about}</Link>
            <LanguageSwitcher />
            <ThemeToggle inline />
            {email ? <AccountLink email={email} /> : <Link className="ledger-login" href="/login">{t.nav.login}</Link>}
          </nav>
        </div>
      </header>
      <main className="ledger-wrap ledger-main">
        <section className="ledger-hero">
          <div>
            <div className="ledger-kicker">{shop ? shop.name : t.home.kicker}</div>
            <h1>{t.home.heroLine1}<br />{t.home.heroLine2}</h1>
            {shop ? (
              <p>
                {shop.role === "owner" ? t.home.roleOwner : t.home.roleHelper}
                {shop.count > 1 && <> · <Link href="/account" className="underline">{t.home.switchShop}</Link></>}
              </p>
            ) : (
              <p>{t.home.tagline}</p>
            )}
          </div>
          <Image className="ledger-art" src="/ledger-555.webp" alt="" width={1000} height={667} sizes="(max-width: 720px) 86px, 43vw" loading="eager" />
        </section>
        <section aria-labelledby="shop-actions">
          <h2 id="shop-actions">{t.home.manageShop}</h2>
          <nav className="ledger-actions" aria-label={t.home.shopActions}>
            {actions.map(({ href, key, icon }) => (
              <Link key={href} href={href}>
                <HomeIcon name={icon} /><span><strong>{t.nav[key]}</strong><small>{t.home[`${key}Hint`]}</small></span><HomeIcon name="arrow" />
              </Link>
            ))}
          </nav>
        </section>
        <nav className="ledger-shortcuts" aria-label={t.home.shopTools}>
          {shortcuts.map(({ href, key, icon }) => <Link key={href} href={href}><HomeIcon name={icon} />{t.nav[key]}</Link>)}
        </nav>
        <Link className="ledger-mobile-about" href="/about">{t.home.aboutLink}</Link>
      </main>
    </div>
  );
}

async function OwnerHome({ t }: { t: Dict }) {
  const owner = await getOwner();
  if (!owner) return <LedgerHome t={t} />;
  const ctx = await getShopContext();
  // Signed in but in no shop yet (closed the setup page early): finish setup first.
  if (!ctx) redirect("/setup");
  const count = (await getMyShops()).length;
  return <LedgerHome t={t} email={owner.email} shop={{ name: ctx.shop.name, role: ctx.role, count }} />;
}

export default async function Home() {
  const { t } = await getT();
  return <Suspense fallback={<LedgerHome t={t} />}><OwnerHome t={t} /></Suspense>;
}
