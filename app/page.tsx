import Link from "next/link";
import { Suspense } from "react";
import { getOwner } from "@/lib/auth";
import AccountLink from "./account-link";

// Header-right auth link. Falls back to "Log masuk" while the owner check streams.
async function AuthLink() {
  const owner = await getOwner();
  return owner ? (
    <AccountLink email={owner.email} />
  ) : (
    <Link
      href="/login"
      className="rounded-full bg-blue-600 text-white px-4 py-2 text-sm font-semibold shadow hover:bg-blue-700 transition"
    >
      Log masuk
    </Link>
  );
}

export default function Home() {
  return (
    <main className="min-h-screen px-4 py-8 sm:py-14 max-w-md sm:max-w-2xl lg:max-w-4xl mx-auto relative">
      <div className="absolute top-4 right-4 sm:top-6 sm:right-6">
        <Suspense
          fallback={
            <Link
              href="/login"
              className="rounded-full bg-blue-600 text-white px-4 py-2 text-sm font-semibold shadow hover:bg-blue-700 transition"
            >
              Log masuk
            </Link>
          }
        >
          <AuthLink />
        </Suspense>
      </div>

      <header className="text-center mb-8 sm:mb-12">
        <h1 className="text-3xl sm:text-4xl font-bold text-[var(--text)]">Buku Saksi</h1>
        <p className="text-muted mt-1 text-sm sm:text-base">Hutang dicatat, pelanggan jadi saksi.</p>
      </header>

      {/* Three big buttons: stacked on phones, row on larger screens */}
      <nav className="grid gap-4 sm:grid-cols-3 sm:gap-5">
        <Link
          href="/snap-bill"
          className="block rounded-2xl bg-emerald-600 text-white p-6 sm:p-5 text-center shadow hover:bg-emerald-700 active:scale-[0.98] transition"
        >
          <div className="text-2xl sm:text-xl font-bold">📸 Snap bil</div>
          <div className="text-emerald-100 text-sm mt-1">Foto pesanan → bil siap</div>
        </Link>
        <Link
          href="/add-debt"
          className="block rounded-2xl bg-blue-600 text-white p-6 sm:p-5 text-center shadow hover:bg-blue-700 active:scale-[0.98] transition"
        >
          <div className="text-2xl sm:text-xl font-bold">✏️ Catat hutang</div>
          <div className="text-blue-100 text-sm mt-1">Satu baris, terus masuk buku</div>
        </Link>
        <Link
          href="/reminders"
          className="block rounded-2xl bg-amber-500 text-white p-6 sm:p-5 text-center shadow hover:bg-amber-600 active:scale-[0.98] transition"
        >
          <div className="text-2xl sm:text-xl font-bold">🔔 Peringatan</div>
          <div className="text-amber-100 text-sm mt-1">Peringatan sopan, satu ketukan</div>
        </Link>
      </nav>

      <nav className="grid grid-cols-2 sm:grid-cols-5 gap-3 mt-8 sm:mt-12 text-sm">
        <Link href="/customers" className="rounded-xl surface border p-3 text-center font-medium hover:hoverable transition">
          👥 Pelanggan
        </Link>
        <Link href="/import" className="rounded-xl surface border p-3 text-center font-medium hover:hoverable transition">
          📖 Import Buku
        </Link>
        <Link href="/ukur" className="rounded-xl surface border p-3 text-center font-medium hover:hoverable transition">
          📊 Ukur
        </Link>
        <Link href="/about" className="rounded-xl surface border p-3 text-center font-medium hover:hoverable transition">
          ℹ️ Tentang
        </Link>
        <Link href="/account" className="rounded-xl surface border p-3 text-center font-medium hover:hoverable transition sm:col-span-1 col-span-2">
          👤 Akaun
        </Link>
      </nav>

      <p className="text-center text-xs text-muted mt-10">
        Bil &amp; buku hutang untuk kedai runcit, warung dan penjual bebas.
      </p>
    </main>
  );
}
