import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getOwner, getShopContext } from "@/lib/auth";
import AccountLink from "./account-link";
import ThemeToggle from "./theme-toggle";
import { HomeIcon } from "./home-icons";
import "./home.css";

const actions = [
  { href: "/snap-bill", label: "Snap bil", icon: "camera", hint: "Foto pesanan jadi bil" },
  { href: "/add-debt", label: "Catat hutang", icon: "pen", hint: "Rekod hutang pelanggan" },
  { href: "/reminders", label: "Peringatan", icon: "bell", hint: "Draf mesej WhatsApp" },
] as const;

const shortcuts = [
  { href: "/customers", label: "Pelanggan", icon: "people" },
  { href: "/import", label: "Import Buku", icon: "import" },
  { href: "/ukur", label: "Ukur", icon: "chart" },
  { href: "/account", label: "Akaun", icon: "person" },
] as const;

function LedgerHome({ email }: { email?: string }) {
  return (
    <div className={email ? "ledger owner" : "ledger"}>
      <header className="ledger-header">
        <div className="ledger-wrap ledger-bar">
          <Link href="/" className="ledger-brand"><HomeIcon name="book" />Buku Saksi</Link>
          <nav aria-label="Navigasi utama" className="ledger-tools">
            <Link className="about-link" href="/about">Tentang</Link>
            <ThemeToggle inline />
            {email ? <AccountLink email={email} /> : <Link className="ledger-login" href="/login">Log masuk</Link>}
          </nav>
        </div>
      </header>
      <main className="ledger-wrap ledger-main">
        <section className="ledger-hero">
          <div>
            <div className="ledger-kicker">Buku 555 digital</div>
            <h1>Hutang dicatat,<br />pelanggan jadi saksi.</h1>
            <p>Bil, hutang dan peringatan untuk kedai anda.</p>
          </div>
          <Image className="ledger-art" src="/ledger-555.webp" alt="" width={1000} height={667} sizes="(max-width: 720px) 86px, 43vw" loading="eager" />
        </section>
        <section aria-labelledby="shop-actions">
          <h2 id="shop-actions">Urus kedai</h2>
          <nav className="ledger-actions" aria-label="Tindakan kedai">
            {actions.map(({href, label, icon, hint}) => (
              <Link key={href} href={href}>
                <HomeIcon name={icon} /><span><strong>{label}</strong><small>{hint}</small></span><HomeIcon name="arrow" />
              </Link>
            ))}
          </nav>
        </section>
        <nav className="ledger-shortcuts" aria-label="Alat kedai">
          {shortcuts.map(({href, label, icon}) => <Link key={href} href={href}><HomeIcon name={icon} />{label}</Link>)}
        </nav>
        <Link className="ledger-mobile-about" href="/about">Tentang Buku Saksi</Link>
      </main>
    </div>
  );
}

async function OwnerHome() {
  const owner = await getOwner();
  // Signed in but no shop yet (closed the setup page early): finish setup first.
  if (owner && !(await getShopContext())) redirect("/setup");
  return <LedgerHome email={owner?.email} />;
}

export default function Home() {
  return <Suspense fallback={<LedgerHome />}><OwnerHome /></Suspense>;
}

