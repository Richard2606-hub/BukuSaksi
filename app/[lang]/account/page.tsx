import { ModuleShell } from "@/app/module-shell";
import Link from "next/link";
import { Suspense } from "react";
import { getMyShops, getOwner, getShopContext } from "@/lib/auth";
import { MAX_OWNED_SHOPS } from "@/lib/roles";
import { shopIsEmpty, isSupabaseEnabled as supabaseEnabled } from "@/lib/store";
import SignOutButton from "./signout-button";
import RenameShop from "./rename-shop";
import ShopSwitcher from "./shop-switcher";
import HelpersPanel from "./helpers-panel";
import DeleteShop from "./delete-shop";
import DuitNowQr from "./duitnow-qr";
import { getT, pageTitle } from "@/lib/i18n-server";
import { fmt } from "@/lib/i18n";

export const generateMetadata = pageTitle((t) => t.nav.account);

async function AccountCard() {
  const { t } = await getT();
  const a = t.account;
  const owner = await getOwner();
  const ctx = await getShopContext();
  const myShops = ctx ? await getMyShops() : [];
  const owned = myShops.filter((s) => s.role === "owner").length;
  const isOwner = ctx?.role === "owner";
  const canDelete = Boolean(ctx && isOwner && supabaseEnabled() && (await shopIsEmpty(ctx.shop.id)));

  return (
    <div className="account-sheet rounded-2xl surface border p-6">
      <p className="text-sm text-muted">{a.shop}</p>
      {ctx ? (
        <>
          {/* The owner renames in place: the name itself becomes the field (audit N16). */}
          {ctx.role === "owner" && supabaseEnabled()
            ? <RenameShop current={ctx.shop.name} />
            : <p className="text-xl font-bold">{ctx.shop.name}</p>}
          <p className="text-sm text-muted">{fmt(a.role, { role: ctx.role === "owner" ? t.common.owner : t.common.helper })}</p>
          <DuitNowQr initial={ctx.shop.duitnow_qr_path} isOwner={isOwner} />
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
            <p className="text-xs text-muted mt-6">{a.noDelete}</p>
          )}
        </>
      ) : owner ? (
        <p className="text-lg">
          <Link href="/setup" className="mod-link underline">{t.setup.title}</Link>
        </p>
      ) : (
        <p className="text-lg text-muted">—</p>
      )}

      <p className="text-sm text-muted mt-4">{a.signedInAs}</p>
      {owner ? (
        <>
          <p className="text-lg font-semibold">{owner.email}</p>
          <SignOutButton />
        </>
      ) : supabaseEnabled() ? (
        <p className="text-lg">
          <Link href="/login" className="mod-link underline">{t.nav.login}</Link>
          <span className="text-muted text-sm"> {a.sessionEnded}</span>
        </p>
      ) : (
        <p className="text-sm text-muted">
          {a.localLoginOff}
        </p>
      )}

      <div className="mt-6 pt-4 border-t border-[var(--border)] text-sm text-muted space-y-1">
        <p>{a.ownData}</p>
        <p>{a.dataPlace}</p>
      </div>
    </div>
  );
}

export default async function AccountPage() {
  const { t } = await getT();
  return (
    <ModuleShell title={t.nav.account} path="/account">
      {/* Skeleton like the other pages, not a "Memuat…" line (audit N13). */}
      <Suspense fallback={
        <div className="account-sheet rounded-2xl surface border p-6 space-y-3" aria-busy="true" aria-label={t.common.loading}>
          <div className="skeleton h-4 w-16" />
          <div className="skeleton h-7 w-48" />
          <div className="skeleton h-4 w-28" />
          <div className="skeleton h-4 w-24 mt-6" />
          <div className="skeleton h-6 w-56" />
        </div>
      }>
        <AccountCard />
      </Suspense>
    </ModuleShell>
  );
}
