import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { requireShop } from "@/lib/auth";
import { addHelper, listShopMembers, removeHelper } from "@/lib/store";
import { MAX_HELPERS, normaliseEmail } from "@/lib/roles";
import { routeT } from "@/lib/i18n-route";
import { fmt } from "@/lib/i18n";
import { inviteOutcome, type InviteOutcome } from "@/lib/invite";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Sends the invitation email so the helper knows they were added. The
// membership row (not the email) is what grants access, so a failed send
// never blocks the owner; the outcome is reported back so the page can say
// whether an email went out, wasn't needed, or the owner should tell them.
async function sendInviteEmail(email: string, redirectTo: string): Promise<InviteOutcome> {
  if (!process.env.SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) return "failed";
  try {
    const admin = createClient(
      process.env.SUPABASE_URL,
      process.env.SUPABASE_SERVICE_ROLE_KEY,
      { auth: { persistSession: false } }
    );
    const { error } = await admin.auth.admin.inviteUserByEmail(email, { redirectTo });
    return inviteOutcome(error);
  } catch {
    return "failed";
  }
}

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

// POST { email }: the owner adds a helper and an invitation email is sent to them.
// They get access when they sign in with that email.
export async function POST(req: NextRequest) {
  const guard = await requireShop("helper.add");
  if (!guard.ok) return guard.res;
  const { t } = await routeT();
  const body = await req.json().catch(() => null);
  const email = typeof body?.email === "string" ? normaliseEmail(body.email) : "";
  if (!EMAIL_RE.test(email)) return NextResponse.json({ error: t.errors.emailInvalid }, { status: 400 });

  const members = await listShopMembers(guard.ctx.shop.id);
  if (members.some((m) => m.email === email)) {
    return NextResponse.json({ error: t.errors.helperExists }, { status: 409 });
  }
  if (members.filter((m) => m.role === "helper").length >= MAX_HELPERS) {
    return NextResponse.json({ error: fmt(t.errors.helpersFull, { max: MAX_HELPERS }) }, { status: 409 });
  }
  const m = await addHelper(guard.ctx.shop.id, email);
  const redirectTo = new URL("/api/auth/callback", new URL(req.url).origin).toString();
  const invite = await sendInviteEmail(m.email, redirectTo);
  return NextResponse.json({
    member: { email: m.email, role: m.role, joined: Boolean(m.user_id) },
    invite,
    invited: invite === "sent",
  });
}

// DELETE { email }: the owner removes a helper (never the owner).
export async function DELETE(req: NextRequest) {
  const guard = await requireShop("helper.remove");
  if (!guard.ok) return guard.res;
  const body = await req.json().catch(() => null);
  const email = typeof body?.email === "string" ? normaliseEmail(body.email) : "";
  const removed = email ? await removeHelper(guard.ctx.shop.id, email) : false;
  if (!removed) return NextResponse.json({ error: (await routeT()).t.errors.helperNotFound }, { status: 404 });
  return NextResponse.json({ ok: true });
}
