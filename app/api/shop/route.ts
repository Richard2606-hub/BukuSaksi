import { NextRequest, NextResponse } from "next/server";
import { getSessionUser, requireShop } from "@/lib/auth";
import { createShopWithOwner, getMembership, renameShop } from "@/lib/store";
import { cleanShopName, SHOP_NAME_MAX } from "@/lib/roles";

const BAD_NAME = () =>
  NextResponse.json({ error: `Nama kedai mesti 2 hingga ${SHOP_NAME_MAX} aksara.` }, { status: 400 });

// POST: first sign-in of a new owner creates their own empty shop (option B).
export async function POST(req: NextRequest) {
  if (!process.env.SUPABASE_URL) {
    return NextResponse.json({ error: "Log masuk dimatikan secara lokal." }, { status: 400 });
  }
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Log masuk pemilik diperlukan." }, { status: 401 });

  const body = await req.json().catch(() => null);
  const name = cleanShopName(body?.name);
  if (!name) return BAD_NAME();

  // One shop per person: an owner or helper who already belongs to a shop can't make another.
  if (await getMembership(user.email)) {
    return NextResponse.json({ error: "Anda sudah mempunyai kedai." }, { status: 409 });
  }
  const shop = await createShopWithOwner(name, user.email, user.id);
  return NextResponse.json({ shop: { id: shop.id, name: shop.name } });
}

// PATCH: the owner renames their shop.
export async function PATCH(req: NextRequest) {
  const guard = await requireShop("shop.rename");
  if (!guard.ok) return guard.res;
  const body = await req.json().catch(() => null);
  const name = cleanShopName(body?.name);
  if (!name) return BAD_NAME();
  const shop = await renameShop(guard.ctx.shop.id, name);
  return NextResponse.json({ shop: { id: guard.ctx.shop.id, name: shop?.name ?? name } });
}
