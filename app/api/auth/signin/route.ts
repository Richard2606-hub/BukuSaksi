import { NextRequest, NextResponse } from "next/server";
import { supabaseServer, isAllowedOwner, safeNextPath } from "@/lib/auth";
import { routeT } from "@/lib/i18n-route";
import { fmt } from "@/lib/i18n";
import { classifyAuthSendError } from "@/lib/auth-errors";
import { checkSigninLimits, clientNetwork, hashKey } from "@/lib/signin-limits";
import { isSupabaseEnabled, logSigninRequest, markSigninSent, recentSigninRequests } from "@/lib/store";

// Email sign-in is guarded twice, because Supabase's built-in mailer sends only a few
// emails an hour for the whole project:
// - a Cloudflare Turnstile CAPTCHA, shown when NEXT_PUBLIC_TURNSTILE_SITE_KEY is set and
//   checked by Supabase itself (Auth > Bot and Abuse Protection), so scripts can't ask;
// - limits per network and per email, counted in the database (lib/signin-limits.ts).

export async function POST(req: NextRequest) {
  const { t } = await routeT();
  if (!process.env.SUPABASE_URL) {
    return NextResponse.json({ error: t.errors.localLoginOff }, { status: 503 });
  }

  const body = await req.json().catch(() => null);
  const email: string = typeof body?.email === "string" ? body.email.trim() : "";
  if (!email || !email.includes("@") || email.length > 254) {
    return NextResponse.json({ error: t.errors.emailInvalid }, { status: 400 });
  }

  // Allowlist: when OWNER_EMAILS is set, only those emails may request a magic link.
  if (!isAllowedOwner(email)) {
    return NextResponse.json({ error: t.errors.notAllowedEmail }, { status: 403 });
  }

  const captchaToken = typeof body?.captcha_token === "string" ? body.captcha_token : "";
  if (process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY && (!captchaToken || captchaToken.length > 4096)) {
    return NextResponse.json({ error: t.errors.captchaNeeded, code: "captcha" }, { status: 400 });
  }

  let requestId: string | null = null;
  if (isSupabaseEnabled()) {
    const secret = process.env.SUPABASE_SERVICE_ROLE_KEY!;
    const ipKey = hashKey("ip", clientNetwork(req.headers), secret);
    const emailKey = hashKey("email", email, secret);
    let recent: Awaited<ReturnType<typeof recentSigninRequests>> | null = null;
    try {
      recent = await recentSigninRequests(ipKey, emailKey);
    } catch (e) {
      // The log is a guard, not a gate: if it can't be read, the CAPTCHA and Supabase's
      // own limit still apply, so sign-in keeps working.
      console.error(e);
    }
    if (recent) {
      const check = checkSigninLimits(recent.ipAttempts, recent.emailSends);
      if (!check.ok) {
        const secs = check.retryAfterSecs;
        const error =
          check.reason === "email_cooldown"
            ? fmt(t.errors.linkCooldown, { secs })
            : secs > 90 * 60
              ? fmt(t.errors.signinTooManyHours, { hours: Math.ceil(secs / 3600) })
              : fmt(t.errors.signinTooManyMins, { mins: Math.ceil(secs / 60) });
        return NextResponse.json({ error, code: "rate_limit", retry_after: secs }, { status: 429 });
      }
      try {
        requestId = await logSigninRequest(ipKey, emailKey);
      } catch (e) {
        console.error(e);
      }
    }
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
      captchaToken: captchaToken || undefined,
    },
  });

  if (error) {
    const mapped = classifyAuthSendError(error.message, error.status, t.errors);
    return NextResponse.json({ error: mapped.error, code: mapped.code }, { status: mapped.status });
  }
  if (requestId) await markSigninSent(requestId).catch((e) => console.error(e));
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
