import { ModuleShell } from "@/app/module-shell";
import Link from "next/link";
import { Suspense } from "react";
import { getOwner, getShopContext } from "@/lib/auth";
import { useSupabase as supabaseEnabled } from "@/lib/store"; // a plain function, not a React hook
import SignOutButton from "./signout-button";
import RenameShop from "./rename-shop";

async function AccountCard() {
  const owner = await getOwner();
  const ctx = await getShopContext();

  return (
    <div className="account-sheet rounded-2xl surface border p-6">
      <p className="text-sm text-muted">Kedai</p>
      {ctx ? (
        <>
          <p className="text-xl font-bold">{ctx.shop.name}</p>
          <p className="text-sm text-muted">Peranan: {ctx.role === "owner" ? "Pemilik" : "Pembantu"}</p>
          {ctx.role === "owner" && supabaseEnabled() && <RenameShop current={ctx.shop.name} />}
        </>
      ) : owner ? (
        <p className="text-lg">
          <Link href="/setup" className="mod-link underline">Sediakan kedai anda</Link>
        </p>
      ) : (
        <p className="text-lg text-muted">—</p>
      )}

      <p className="text-sm text-muted mt-4">Log masuk sebagai</p>
      {owner ? (
        <>
          <p className="text-lg font-semibold">{owner.email}</p>
          <SignOutButton />
        </>
      ) : supabaseEnabled() ? (
        <p className="text-lg">
          <Link href="/login" className="mod-link underline">Log masuk</Link>
          <span className="text-muted text-sm"> (sesi tamat)</span>
        </p>
      ) : (
        <p className="text-sm text-muted">
          Log masuk dimatikan secara lokal — set SUPABASE_URL untuk aktifkan akaun pemilik.
        </p>
      )}

      <div className="mt-6 pt-4 border-t border-[var(--border)] text-sm text-muted space-y-1">
        <p>🔐 Setiap kedai hanya nampak data sendiri.</p>
        <p>👥 Pelanggan tak perlu akaun — pautan WhatsApp mereka ialah kunci.</p>
        <p>🇲🇾 Pangkalan data di Singapura. Tiada IC atau nombor bank disimpan.</p>
      </div>
    </div>
  );
}

export default function AccountPage() {
  return (
    <ModuleShell title="Akaun" path="/account">
      <Suspense fallback={<div className="account-sheet rounded-2xl surface border p-6 text-muted">Memuat…</div>}>
        <AccountCard />
      </Suspense>
    </ModuleShell>
  );
}
