import { NextRequest, NextResponse } from "next/server";
import { CURRENT_SHOP_COOKIE, SHOP_COOKIE_OPTIONS, getSessionUser, requireShop } from "@/lib/auth";
import { createShopWithOwner, deleteEmptyShop, getShopById, listMemberships, renameShop, setShopDuitNowQr } from "@/lib/store";
import { getMyShops, getShopContext } from "@/lib/auth";
import { cleanShopName, MAX_OWNED_SHOPS, SHOP_NAME_MAX, sameShopName } from "@/lib/roles";
import { routeT } from "@/lib/i18n-route";
import { fmt } from "@/lib/i18n";
import type { Dict } from "@/lib/dictionaries/ms";

const BAD_NAME = (t: Dict) =>
  NextResponse.json({ error: fmt(t.errors.shopNameLength, { max: SHOP_NAME_MAX }) }, { status: 400 });

// GET: the signed-in person's shops, their role in each and the one they're working in,
// so the setup page can tell an invited helper from a new owner and the shop bar can show it.
// Local dev without Supabase has no sign-in and runs as the owner of one shop.
export async function GET() {
  const user = await getSessionUser();
  if (!user && process.env.SUPABASE_URL) {
    return NextResponse.json({ error: (await routeT()).t.errors.ownerLoginRequired }, { status: 401 });
  }
  const [myShops, ctx] = await Promise.all([getMyShops(), getShopContext()]);
  return NextResponse.json({
    shops: myShops.map((s) => ({ id: s.shop.id, name: s.shop.name, role: s.role })),
    has_any_shop: myShops.length > 0,
    current_id: ctx?.shop.id ?? null,
  });
}

// POST: any signed-in person creates a shop they own (their first, or another one).
export async function POST(req: NextRequest) {
  const { t } = await routeT();
  if (!process.env.SUPABASE_URL) {
    return NextResponse.json({ error: t.errors.localLoginOff }, { status: 400 });
  }
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: t.errors.ownerLoginRequired }, { status: 401 });

  const body = await req.json().catch(() => null);
  const name = cleanShopName(body?.name);
  if (!name) return BAD_NAME(t);

  const owned = (await listMemberships(user.email)).filter((m) => m.role === "owner");
  // Also stops a double tap on "Mula guna" from making the same shop twice.
  const ownedShops = await Promise.all(owned.map((m) => getShopById(m.shop_id)));
  if (ownedShops.some((s) => s && sameShopName(s.name, name))) {
    return NextResponse.json({ error: fmt(t.errors.shopNameTaken, { name }) }, { status: 409 });
  }
  if (owned.length >= MAX_OWNED_SHOPS) {
    return NextResponse.json(
      { error: fmt(t.errors.shopLimit, { max: MAX_OWNED_SHOPS }) },
      { status: 409 }
    );
  }
  const shop = await createShopWithOwner(name, user.email, user.id);
  // Start working in the new shop straight away.
  const res = NextResponse.json({ shop: { id: shop.id, name: shop.name } });
  res.cookies.set(CURRENT_SHOP_COOKIE, shop.id, SHOP_COOKIE_OPTIONS);
  return res;
}

const QR_DATA_RE = /^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/;
const QR_MAX_BYTES = 300_000;

// PATCH: the owner renames the shop or updates its DuitNow QR image.
export async function PATCH(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const hasQr = Boolean(body && typeof body === "object" && "duitnow_qr_path" in body);
  const guard = await requireShop(hasQr ? "shop.qr" : "shop.rename");
  if (!guard.ok) return guard.res;
  const { t } = await routeT();

  if (hasQr) {
    const raw = body.duitnow_qr_path;
    if (raw !== null && (typeof raw !== "string" || raw.length > QR_MAX_BYTES || !QR_DATA_RE.test(raw))) {
      return NextResponse.json({ error: t.account.qrInvalid }, { status: 400 });
    }
    const shop = await setShopDuitNowQr(guard.ctx.shop.id, raw);
    return NextResponse.json({ shop: { id: guard.ctx.shop.id, name: shop?.name ?? guard.ctx.shop.name, duitnow_qr_path: shop?.duitnow_qr_path ?? raw } });
  }

  const name = cleanShopName(body?.name);
  if (!name) return BAD_NAME(t);
  const shop = await renameShop(guard.ctx.shop.id, name);
  return NextResponse.json({ shop: { id: guard.ctx.shop.id, name: shop?.name ?? name } });
}

// DELETE { confirm_name }: the owner deletes the shop they're working in, only while it's empty.
// Shops with records can't be erased: entries are append-only and customers may still hold links.
export async function DELETE(req: NextRequest) {
  const guard = await requireShop("shop.delete");
  if (!guard.ok) return guard.res;
  const { t } = await routeT();
  if (!process.env.SUPABASE_URL) {
    return NextResponse.json({ error: t.errors.localDeleteOff }, { status: 400 });
  }
  const { shop } = guard.ctx;
  const body = await req.json().catch(() => null);
  const typed = typeof body?.confirm_name === "string" ? body.confirm_name : "";
  if (!sameShopName(typed, shop.name)) {
    return NextResponse.json({ error: t.errors.shopNameMismatch }, { status: 400 });
  }
  const result = await deleteEmptyShop(shop.id);
  if (result === "not_empty") {
    return NextResponse.json(
      { error: t.errors.shopHasRecords },
      { status: 409 }
    );
  }
  if (result === "not_found") return NextResponse.json({ error: t.errors.shopNotFound }, { status: 404 });
  // Forget the deleted shop; the next page falls back to another shop, or to setup.
  const res = NextResponse.json({ ok: true });
  res.cookies.set(CURRENT_SHOP_COOKIE, "", { ...SHOP_COOKIE_OPTIONS, maxAge: 0 });
  return res;
}
