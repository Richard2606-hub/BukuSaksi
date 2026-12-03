import Link from "next/link";

export default function Home() {
  return (
    <main className="min-h-screen bg-slate-50 px-4 py-10 max-w-md mx-auto">
      <header className="text-center mb-8">
        <h1 className="text-3xl font-bold text-slate-900">Buku Saksi</h1>
        <p className="text-slate-500 mt-1 text-sm">Hutang dicatat, pelanggan jadi saksi.</p>
      </header>

      <nav className="grid gap-4">
        <Link href="/snap-bill" className="block rounded-2xl bg-emerald-600 text-white p-6 text-center shadow active:scale-[0.98] transition">
          <div className="text-2xl font-bold">📸 Snap bil</div>
          <div className="text-emerald-100 text-sm mt-1">Foto pesanan → bil siap</div>
        </Link>
        <Link href="/add-debt" className="block rounded-2xl bg-blue-600 text-white p-6 text-center shadow active:scale-[0.98] transition">
          <div className="text-2xl font-bold">✏️ Catat hutang</div>
          <div className="text-blue-100 text-sm mt-1">Satu baris, terus masuk buku</div>
        </Link>
        <Link href="/reminders" className="block rounded-2xl bg-amber-500 text-white p-6 text-center shadow active:scale-[0.98] transition">
          <div className="text-2xl font-bold">🔔 Peringatan</div>
          <div className="text-amber-100 text-sm mt-1">Peringatan sopan, satu ketukan</div>
        </Link>
      </nav>

      <nav className="grid grid-cols-2 gap-3 mt-8 text-sm">
        <Link href="/customers" className="rounded-xl bg-white border border-slate-200 p-3 text-center font-medium">👥 Pelanggan</Link>
        <Link href="/import" className="rounded-xl bg-white border border-slate-200 p-3 text-center font-medium">📖 Import Buku</Link>
        <Link href="/ukur" className="rounded-xl bg-white border border-slate-200 p-3 text-center font-medium">📊 Ukur</Link>
        <Link href="/about" className="rounded-xl bg-white border border-slate-200 p-3 text-center font-medium">ℹ️ Tentang</Link>
      </nav>
    </main>
  );
}
