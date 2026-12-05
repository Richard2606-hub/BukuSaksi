import { NextRequest, NextResponse } from "next/server";
import { supabaseServer, isAllowedOwner } from "@/lib/auth";

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const email: string = typeof body?.email === "string" ? body.email.trim() : "";
  if (!email || !email.includes("@")) {
    return NextResponse.json({ error: "email required" }, { status: 400 });
  }

  // Allowlist: when OWNER_EMAILS is set, only those emails may request a magic link.
  if (!isAllowedOwner(email)) {
    return NextResponse.json({ error: "Emel ini tidak dibenarkan log masuk." }, { status: 403 });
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
    return NextResponse.json({ error: error.message }, { status: 400 });
  }
  return NextResponse.json({ ok: true, message: "Semak emel anda untuk pautan log masuk." });
}

// Sign out
export async function DELETE() {
  const supabase = supabaseServer();
  await supabase.auth.signOut();
  return NextResponse.json({ ok: true });
}
