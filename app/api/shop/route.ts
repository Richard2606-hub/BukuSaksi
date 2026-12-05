import { NextRequest, NextResponse } from "next/server";
import { CURRENT_SHOP_COOKIE, SHOP_COOKIE_OPTIONS, getSessionUser, requireShop } from "@/lib/auth";
import { createShopWithOwner, deleteEmptyShop, getShopById, listMemberships, renameShop } from "@/lib/store";
import { getMyShops } from "@/lib/auth";
import { cleanShopName, MAX_OWNED_SHOPS, SHOP_NAME_MAX, sameShopName } from "@/lib/roles";

const BAD_NAME = () =>
  NextResponse.json({ error: `Nama kedai mesti 2 hingga ${SHOP_NAME_MAX} aksara.` }, { status: 400 });

// GET: the signed-in person's shops and their role in each, so the setup page
// can tell an invited helper apart from a brand-new owner.
export async function GET() {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Log masuk pemilik diperlukan." }, { status: 401 });
  const myShops = await getMyShops();
  return NextResponse.json({
    shops: myShops.map((s) => ({ id: s.shop.id, name: s.shop.name, role: s.role })),
    has_any_shop: myShops.length > 0,
  });
}

// POST: any signed-in person creates a shop they own (their first, or another one).
export async function POST(req: NextRequest) {
  if (!process.env.SUPABASE_URL) {
    return NextResponse.json({ error: "Log masuk dimatikan secara lokal." }, { status: 400 });
  }
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Log masuk pemilik diperlukan." }, { status: 401 });

  const body = await req.json().catch(() => null);
  const name = cleanShopName(body?.name);
  if (!name) return BAD_NAME();

  const owned = (await listMemberships(user.email)).filter((m) => m.role === "owner");
  // Also stops a double tap on "Mula guna" from making the same shop twice.
  const ownedShops = await Promise.all(owned.map((m) => getShopById(m.shop_id)));
  if (ownedShops.some((s) => s && sameShopName(s.name, name))) {
    return NextResponse.json({ error: `Anda sudah ada kedai bernama "${name}".` }, { status: 409 });
  }
  if (owned.length >= MAX_OWNED_SHOPS) {
    return NextResponse.json(
      { error: `Anda sudah memiliki ${MAX_OWNED_SHOPS} kedai, iaitu had maksimum.` },
      { status: 409 }
    );
  }
  const shop = await createShopWithOwner(name, user.email, user.id);
  // Start working in the new shop straight away.
  const res = NextResponse.json({ shop: { id: shop.id, name: shop.name } });
  res.cookies.set(CURRENT_SHOP_COOKIE, shop.id, SHOP_COOKIE_OPTIONS);
  return res;
}

// PATCH: the owner renames the shop they're working in.
export async function PATCH(req: NextRequest) {
  const guard = await requireShop("shop.rename");
  if (!guard.ok) return guard.res;
  const body = await req.json().catch(() => null);
  const name = cleanShopName(body?.name);
  if (!name) return BAD_NAME();
  const shop = await renameShop(guard.ctx.shop.id, name);
  return NextResponse.json({ shop: { id: guard.ctx.shop.id, name: shop?.name ?? name } });
}

// DELETE { confirm_name }: the owner deletes the shop they're working in, only while it's empty.
// Shops with records can't be erased: entries are append-only and customers may still hold links.
export async function DELETE(req: NextRequest) {
  const guard = await requireShop("shop.delete");
  if (!guard.ok) return guard.res;
  if (!process.env.SUPABASE_URL) {
    return NextResponse.json({ error: "Padam kedai dimatikan secara lokal." }, { status: 400 });
  }
  const { shop } = guard.ctx;
  const body = await req.json().catch(() => null);
  const typed = typeof body?.confirm_name === "string" ? body.confirm_name : "";
  if (!sameShopName(typed, shop.name)) {
    return NextResponse.json({ error: "Nama kedai tidak sepadan." }, { status: 400 });
  }
  const result = await deleteEmptyShop(shop.id);
  if (result === "not_empty") {
    return NextResponse.json(
      { error: "Kedai ini sudah ada rekod, jadi tidak boleh dipadam." },
      { status: 409 }
    );
  }
  if (result === "not_found") return NextResponse.json({ error: "Kedai tidak dijumpai." }, { status: 404 });
  // Forget the deleted shop; the next page falls back to another shop, or to setup.
  const res = NextResponse.json({ ok: true });
  res.cookies.set(CURRENT_SHOP_COOKIE, "", { ...SHOP_COOKIE_OPTIONS, maxAge: 0 });
  return res;
}
