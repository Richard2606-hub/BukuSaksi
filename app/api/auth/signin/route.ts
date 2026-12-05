import { NextRequest, NextResponse } from "next/server";
import { supabaseServer, isAllowedOwner, safeNextPath } from "@/lib/auth";
import { routeT } from "@/lib/i18n-route";
import { fmt } from "@/lib/i18n";
import { classifyAuthSendError } from "@/lib/auth-errors";

// Lightweight per-email cooldown (ms) to prevent accidental double-taps from
// burning Supabase's shared built-in email quota.
const COOLDOWN_MS = 60_000;
const lastSentAt = new Map<string, number>();

export async function POST(req: NextRequest) {
  const { t } = await routeT();
  if (!process.env.SUPABASE_URL) {
    return NextResponse.json({ error: t.errors.localLoginOff }, { status: 503 });
  }

  const body = await req.json().catch(() => null);
  const email: string = typeof body?.email === "string" ? body.email.trim() : "";
  if (!email || !email.includes("@")) {
    return NextResponse.json({ error: t.errors.emailInvalid }, { status: 400 });
  }

  // Allowlist: when OWNER_EMAILS is set, only those emails may request a magic link.
  if (!isAllowedOwner(email)) {
    return NextResponse.json({ error: t.errors.notAllowedEmail }, { status: 403 });
  }

  const key = email.toLowerCase();
  const prev = lastSentAt.get(key);
  if (prev && Date.now() - prev < COOLDOWN_MS) {
    const waitSecs = Math.ceil((COOLDOWN_MS - (Date.now() - prev)) / 1000);
    return NextResponse.json(
      {
        error: fmt(t.errors.linkCooldown, { secs: waitSecs }),
        code: "rate_limit",
        retry_after: waitSecs,
      },
      { status: 429 }
    );
  }

  const origin = new URL(req.url).origin;
  // Where to land after the link; same-site paths only (the callback checks again).
  const next = safeNextPath(body?.next, origin);
  const redirect = new URL("/api/auth/callback", origin);
  if (next !== "/") redirect.searchParams.set("next", next);
  const supabase = supabaseServer();
  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: {
      emailRedirectTo: redirect.toString(),
      shouldCreateUser: true, // creation itself is gated by the allowlist above
    },
  });

  if (error) {
    const mapped = classifyAuthSendError(error.message, error.status, t.errors);
    return NextResponse.json({ error: mapped.error, code: mapped.code }, { status: mapped.status });
  }
  lastSentAt.set(key, Date.now());
  return NextResponse.json({ ok: true, message: "Semak emel anda untuk pautan log masuk." });
}

// Sign out
export async function DELETE() {
  if (!process.env.SUPABASE_URL) {
    return NextResponse.json({ ok: true });
  }
  const supabase = supabaseServer();
  await supabase.auth.signOut();
  return NextResponse.json({ ok: true });
}
