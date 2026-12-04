import Link from "next/link";
import { Suspense } from "react";
import { getOwner } from "@/lib/auth";
import { getShop, useSupabase } from "@/lib/store";
import SignOutButton from "./signout-button";

function AccountCard() {
  return <AccountCardInner />;
}

async function AccountCardInner() {
  const owner = await getOwner();
  const shop = await getShop();

  return (
    <div className="rounded-2xl surface border p-6">
      <p className="text-sm text-muted">Kedai</p>
      <p className="text-xl font-bold">{shop.name}</p>

      <p className="text-sm text-muted mt-4">Log masuk sebagai</p>
      {owner ? (
        <>
          <p className="text-lg font-semibold">{owner.email}</p>
          <SignOutButton />
        </>
      ) : useSupabase() ? (
        <p className="text-lg">
          <Link href="/login" className="text-blue-400 underline">Log masuk</Link>
          <span className="text-muted text-sm"> (sesi tamat)</span>
        </p>
      ) : (
        <p className="text-sm text-muted">
          Log masuk dimatikan secara lokal — set SUPABASE_URL untuk aktifkan akaun pemilik.
        </p>
      )}

      <div className="mt-6 pt-4 border-t border-[var(--border)] text-sm text-muted space-y-1">
        <p>🔐 Data kedai dilindungi dengan log masuk pemilik.</p>
        <p>👥 Pelanggan tak perlu akaun — pautan WhatsApp mereka ialah kunci.</p>
        <p>🇲🇾 Pangkalan data di Singapura. Tiada IC atau nombor bank disimpan.</p>
      </div>
    </div>
  );
}

export default function AccountPage() {
  return (
    <main className="min-h-screen px-4 py-8 max-w-md sm:max-w-lg mx-auto">
      <div className="flex items-center gap-2 mb-4">
        <Link href="/" className="text-blue-400">← Utama</Link>
        <h1 className="text-xl font-bold">Akaun</h1>
      </div>
      <Suspense fallback={<div className="rounded-2xl surface border p-6 text-muted">Memuat…</div>}>
        <AccountCard />
      </Suspense>
    </main>
  );
}
