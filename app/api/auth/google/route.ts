import { NextRequest, NextResponse } from "next/server";
import { createServerClient } from "@supabase/ssr";

// Initiates Google OAuth via Supabase Auth.
// Bypasses email magic-link rate limits and mobile in-app-browser PKCE issues.
export async function GET(req: NextRequest) {
  const url = new URL(req.url);
  const rawNext = url.searchParams.get("next");
  const next = rawNext && rawNext.startsWith("/") && !rawNext.startsWith("//") ? rawNext : "/";

  if (!process.env.SUPABASE_URL) {
    return NextResponse.redirect(new URL(next, url.origin));
  }

  const callback = new URL("/api/auth/callback", url.origin);
  if (next !== "/") callback.searchParams.set("next", next);

  // Collect cookies set by Supabase (PKCE code verifier) so we can attach them to the redirect.
  const cookiesToApply: { name: string; value: string; options: Record<string, unknown> }[] = [];
  const supabase = createServerClient(
    process.env.SUPABASE_URL,
    process.env.SUPABASE_ANON_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY!,
    {
      cookies: {
        getAll: () => req.cookies.getAll(),
        setAll: (cookiesToSet) => {
          for (const c of cookiesToSet) {
            cookiesToApply.push(c);
          }
        },
      },
    }
  );

  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo: callback.toString(),
    },
  });

  if (error || !data?.url) {
    return NextResponse.redirect(new URL("/login?error=oauth", url.origin));
  }

  const res = NextResponse.redirect(data.url);
  for (const { name, value, options } of cookiesToApply) {
    res.cookies.set(name, value, options as Parameters<typeof res.cookies.set>[2]);
  }
  return res;
}
