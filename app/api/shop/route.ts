import { NextRequest, NextResponse } from "next/server";
import { CURRENT_SHOP_COOKIE, SHOP_COOKIE_OPTIONS, getSessionUser, requireShop } from "@/lib/auth";
import { createShopWithOwner, listMemberships, renameShop } from "@/lib/store";
import { cleanShopName, MAX_OWNED_SHOPS, SHOP_NAME_MAX } from "@/lib/roles";

const BAD_NAME = () =>
  NextResponse.json({ error: `Nama kedai mesti 2 hingga ${SHOP_NAME_MAX} aksara.` }, { status: 400 });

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

  const owned = (await listMemberships(user.email)).filter((m) => m.role === "owner").length;
  if (owned >= MAX_OWNED_SHOPS) {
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
