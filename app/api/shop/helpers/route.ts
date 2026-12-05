import { NextRequest, NextResponse } from "next/server";
import { requireShop } from "@/lib/auth";
import { addHelper, listShopMembers, removeHelper } from "@/lib/store";
import { MAX_HELPERS, normaliseEmail } from "@/lib/roles";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// GET: who is in the shop being worked in (owner and helpers can both see this).
export async function GET() {
  const guard = await requireShop();
  if (!guard.ok) return guard.res;
  const members = await listShopMembers(guard.ctx.shop.id);
  return NextResponse.json({
    members: members.map((m) => ({ email: m.email, role: m.role, joined: Boolean(m.user_id) })),
    max_helpers: MAX_HELPERS,
  });
}

// POST { email }: the owner adds a helper. They get access when they sign in with that email.
export async function POST(req: NextRequest) {
  const guard = await requireShop("helper.add");
  if (!guard.ok) return guard.res;
  const body = await req.json().catch(() => null);
  const email = typeof body?.email === "string" ? normaliseEmail(body.email) : "";
  if (!EMAIL_RE.test(email)) return NextResponse.json({ error: "Emel tidak sah." }, { status: 400 });

  const members = await listShopMembers(guard.ctx.shop.id);
  if (members.some((m) => m.email === email)) {
    return NextResponse.json({ error: "Emel ini sudah ada dalam kedai ini." }, { status: 409 });
  }
  if (members.filter((m) => m.role === "helper").length >= MAX_HELPERS) {
    return NextResponse.json({ error: `Had ${MAX_HELPERS} pembantu sudah penuh. Buang seorang dahulu.` }, { status: 409 });
  }
  const m = await addHelper(guard.ctx.shop.id, email);
  return NextResponse.json({ member: { email: m.email, role: m.role, joined: Boolean(m.user_id) } });
}

// DELETE { email }: the owner removes a helper (never the owner).
export async function DELETE(req: NextRequest) {
  const guard = await requireShop("helper.remove");
  if (!guard.ok) return guard.res;
  const body = await req.json().catch(() => null);
  const email = typeof body?.email === "string" ? normaliseEmail(body.email) : "";
  const removed = email ? await removeHelper(guard.ctx.shop.id, email) : false;
  if (!removed) return NextResponse.json({ error: "Pembantu tidak dijumpai." }, { status: 404 });
  return NextResponse.json({ ok: true });
}
