import { NextRequest, NextResponse } from "next/server";
import { supabaseServer, isAllowedOwner } from "@/lib/auth";
import { classifyAuthSendError } from "@/lib/auth-errors";

// Lightweight per-email cooldown (ms) to prevent accidental double-taps from
// burning Supabase's shared built-in email quota.
const COOLDOWN_MS = 60_000;
const lastSentAt = new Map<string, number>();

export async function POST(req: NextRequest) {
  if (!process.env.SUPABASE_URL) {
    return NextResponse.json(
      { error: "Log masuk dimatikan secara lokal." },
      { status: 503 }
    );
  }

  const body = await req.json().catch(() => null);
  const email: string = typeof body?.email === "string" ? body.email.trim() : "";
  if (!email || !email.includes("@")) {
    return NextResponse.json({ error: "email required" }, { status: 400 });
  }

  // Allowlist: when OWNER_EMAILS is set, only those emails may request a magic link.
  if (!isAllowedOwner(email)) {
    return NextResponse.json({ error: "Emel ini tidak dibenarkan log masuk." }, { status: 403 });
  }

  const key = email.toLowerCase();
  const prev = lastSentAt.get(key);
  if (prev && Date.now() - prev < COOLDOWN_MS) {
    const waitSecs = Math.ceil((COOLDOWN_MS - (Date.now() - prev)) / 1000);
    return NextResponse.json(
      {
        error: `Pautan sudah dihantar sebentar tadi. Sila semak emel anda atau tunggu ${waitSecs} saat (atau log masuk dengan Google).`,
        code: "rate_limit",
        retry_after: waitSecs,
      },
      { status: 429 }
    );
  }

  const origin = new URL(req.url).origin;
  // Where to land after the link; same-site paths only (the callback checks again).
  const next = typeof body?.next === "string" && body.next.startsWith("/") && !body.next.startsWith("//") ? body.next : "/";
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
    const mapped = classifyAuthSendError(error.message, error.status);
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
