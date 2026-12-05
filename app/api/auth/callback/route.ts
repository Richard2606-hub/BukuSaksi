import { NextRequest, NextResponse } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { isAllowedOwner } from "@/lib/auth";
import { linkMemberUser, listMemberships } from "@/lib/store";

// Sign-in callback (email link or Google): exchanges the code for a session cookie,
// then sends someone with no shop to set one up, and everyone else where they were going.
export async function GET(req: NextRequest) {
  const url = new URL(req.url);
  const code = url.searchParams.get("code");
  const next = safeNext(url.searchParams.get("next"));

  const go = (path: string) => NextResponse.redirect(new URL(path, url.origin));

  if (!process.env.SUPABASE_URL) return go(next);
  if (!code) return go("/login?error=link");

  const response = go(next);
  const supabase = createServerClient(
    process.env.SUPABASE_URL,
    process.env.SUPABASE_ANON_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY!,
    {
      cookies: {
        getAll: () => req.cookies.getAll(),
        setAll: (cookiesToSet) => {
          for (const { name, value, options } of cookiesToSet) {
            response.cookies.set(name, value, options);
          }
        },
      },
    }
  );

  const { data, error } = await supabase.auth.exchangeCodeForSession(code);
  // Expired or reused link, or opened in a different browser than the one that asked for it.
  if (error || !data.user?.email) return go("/login?error=link");
  if (!isAllowedOwner(data.user.email)) return go("/login?error=not_allowed");

  const members = await listMemberships(data.user.email);
  if (members.length === 0) {
    // In no shop yet (not even as a helper): keep the session cookies, set up a shop first.
    response.headers.set("Location", new URL("/setup", url.origin).toString());
    return response;
  }
  if (members.some((m) => !m.user_id)) await linkMemberUser(data.user.email, data.user.id);
  return response;
}

// Only same-site paths, so the link can't be used to redirect elsewhere.
function safeNext(next: string | null): string {
  if (!next || !next.startsWith("/") || next.startsWith("//")) return "/";
  return next;
}
