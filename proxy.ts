import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";

// Refreshes the owner's auth session cookie and guards owner pages.
// (Next 16: the middleware file convention is renamed to proxy.)
// Customer pages (/c/*) are deliberately public: the one-time link is the key.
const PROTECTED_PREFIXES = ["/customers", "/add-debt", "/snap-bill", "/import", "/reminders", "/account", "/ukur", "/setup"];

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  const isProtected = PROTECTED_PREFIXES.some(
    (p) => pathname === p || pathname.startsWith(p + "/")
  );

  const response = NextResponse.next({ request });

  if (!process.env.SUPABASE_URL) return response; // auth disabled in dev without Supabase

  const supabase = createServerClient(
    process.env.SUPABASE_URL,
    process.env.SUPABASE_ANON_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY!,
    {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: (cookiesToSet) => {
          for (const { name, value, options } of cookiesToSet) {
            response.cookies.set(name, value, options);
          }
        },
      },
    }
  );

  const { data } = await supabase.auth.getUser();

  if (isProtected && !data.user) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.searchParams.set("next", pathname);
    return NextResponse.redirect(url);
  }

  return response;
}

export const config = {
  matcher: [
    // run on owner pages and the auth callback; skip static assets and customer links
    "/((?!_next/static|_next/image|favicon.ico|api/|c/).*)",
  ],
};
