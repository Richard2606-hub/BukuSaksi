import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { LOCALE_COOKIE, routeLocale } from "@/lib/i18n";

// Refreshes the owner's auth session cookie and guards owner pages.
// (Next 16: the middleware file convention is renamed to proxy.)
// Customer pages (/c/*) are deliberately public: the one-time link is the key.
const PROTECTED_PREFIXES = ["/customers", "/add-debt", "/snap-bill", "/import", "/reminders", "/account", "/ukur", "/setup"];

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Language: URLs carry none. "/en/about" saves en in the cookie and shows "/about";
  // every other path is served from its language tree (app/[lang]) under the same URL.
  const route = routeLocale(pathname, request.cookies.get(LOCALE_COOKIE)?.value);
  if ("redirect" in route) {
    const url = request.nextUrl.clone();
    url.pathname = route.redirect;
    const redirect = NextResponse.redirect(url);
    redirect.cookies.set(LOCALE_COOKIE, route.locale, { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax" });
    return redirect;
  }

  const isProtected = PROTECTED_PREFIXES.some(
    (p) => pathname === p || pathname.startsWith(p + "/")
  );

  const localeUrl = request.nextUrl.clone();
  localeUrl.pathname = route.rewrite;
  const response = NextResponse.rewrite(localeUrl, { request });

  // Customer links stay public and never touch the owner's session, as when /c/ was outside this matcher.
  if (pathname.startsWith("/c/")) return response;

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
    // every page (including customer links, for their language); skip API routes,
    // Next.js internals and files with an extension (public/ images, favicon)
    "/((?!api/|_next|__next|favicon.ico|.*\\..*).*)",
  ],
};
