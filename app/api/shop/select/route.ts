import { NextRequest, NextResponse } from "next/server";
import { CURRENT_SHOP_COOKIE, SHOP_COOKIE_OPTIONS, getSessionUser } from "@/lib/auth";
import { listMemberships } from "@/lib/store";
import { routeT } from "@/lib/i18n-route";

// POST { shop_id }: switch which shop the signed-in person is working in.
// Only to a shop they belong to; the cookie is a preference, never a permission.
export async function POST(req: NextRequest) {
  const { t } = await routeT();
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: t.errors.ownerLoginRequired }, { status: 401 });
  const body = await req.json().catch(() => null);
  const shopId = typeof body?.shop_id === "string" ? body.shop_id : "";
  const member = (await listMemberships(user.email)).find((m) => m.shop_id === shopId);
  if (!member) return NextResponse.json({ error: t.errors.notMember }, { status: 403 });
  const res = NextResponse.json({ ok: true, role: member.role });
  res.cookies.set(CURRENT_SHOP_COOKIE, shopId, SHOP_COOKIE_OPTIONS);
  return res;
}
