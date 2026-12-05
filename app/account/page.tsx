import { ModuleShell } from "@/app/module-shell";
import Link from "next/link";
import { Suspense } from "react";
import { getMyShops, getOwner, getShopContext } from "@/lib/auth";
import { MAX_OWNED_SHOPS } from "@/lib/roles";
import { shopIsEmpty, useSupabase as supabaseEnabled } from "@/lib/store"; // a plain function, not a React hook
import SignOutButton from "./signout-button";
import RenameShop from "./rename-shop";
import ShopSwitcher from "./shop-switcher";
import HelpersPanel from "./helpers-panel";
import DeleteShop from "./delete-shop";

async function AccountCard() {
  const owner = await getOwner();
  const ctx = await getShopContext();
  const myShops = ctx ? await getMyShops() : [];
  const owned = myShops.filter((s) => s.role === "owner").length;
  const isOwner = ctx?.role === "owner";
  const canDelete = Boolean(ctx && isOwner && supabaseEnabled() && (await shopIsEmpty(ctx.shop.id)));

  return (
    <div className="account-sheet rounded-2xl surface border p-6">
      <p className="text-sm text-muted">Kedai</p>
      {ctx ? (
        <>
          <p className="text-xl font-bold">{ctx.shop.name}</p>
          <p className="text-sm text-muted">Peranan: {ctx.role === "owner" ? "Pemilik" : "Pembantu"}</p>
          {ctx.role === "owner" && supabaseEnabled() && <RenameShop current={ctx.shop.name} />}
          {supabaseEnabled() && <HelpersPanel isOwner={ctx.role === "owner"} />}
          {supabaseEnabled() && (
            <ShopSwitcher
              shops={myShops.map((s) => ({ id: s.shop.id, name: s.shop.name, role: s.role }))}
              currentId={ctx.shop.id}
              canCreate={isOwner && owned < MAX_OWNED_SHOPS}
            />
          )}
          {canDelete && <DeleteShop name={ctx.shop.name} />}
          {isOwner && supabaseEnabled() && !canDelete && (
            <p className="text-xs text-muted mt-6">Kedai yang sudah ada rekod tidak boleh dipadam.</p>
          )}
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
        <p>🔐 Setiap kedai hanya nampak data sendiri. Satu emel boleh memiliki beberapa kedai dan membantu di kedai lain.</p>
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
