// Owner auth (Supabase magic link / Google) and the shop the signed-in person belongs to.
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { io } from "next/cache";
import { getShopById, linkMemberUser, listMemberships, localDevShop, type Shop } from "./store";
import { canDo, pickCurrentShop, type ShopRole } from "./roles";
import { routeT } from "./i18n-route";

// Remembers which shop a person who belongs to several is working in.
export const CURRENT_SHOP_COOKIE = "bs_shop";
export const SHOP_COOKIE_OPTIONS = {
  httpOnly: true,
  sameSite: "lax" as const,
  secure: process.env.NODE_ENV === "production",
  path: "/",
  maxAge: 60 * 60 * 24 * 365,
};

export function supabaseServer() {
  return createServerClient(
    process.env.SUPABASE_URL!,
    process.env.SUPABASE_ANON_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY!,
    {
      cookies: {
        getAll: async () => (await cookies()).getAll(),
        setAll: async (cookiesToSet) => {
          const store = await cookies();
          for (const { name, value, options } of cookiesToSet) {
            try {
              store.set(name, value, options);
            } catch {
              // set from a Server Component is fine to ignore (proxy refreshes)
            }
          }
        },
      },
    }
  );
}

interface SessionUser {
  id: string;
  email: string;
}

// The signed-in person, or null. Applies the optional OWNER_EMAILS allowlist.
export async function getSessionUser(): Promise<SessionUser | null> {
  if (!process.env.SUPABASE_URL) return null;
  const supabase = supabaseServer();
  const { data } = await supabase.auth.getUser();
  if (!data.user?.email) return null;
  if (!isAllowedOwner(data.user.email)) return null;
  return { id: data.user.id, email: data.user.email };
}

// Kept for pages that only need the email.
export async function getOwner(): Promise<{ email: string } | null> {
  const user = await getSessionUser();
  return user ? { email: user.email } : null;
}

// OWNER_EMAILS: optional comma-separated allowlist. When unset, anyone may sign in
// and gets their own shop (option B). When set, only listed emails may sign in.
export function isAllowedOwner(email: string): boolean {
  const allowed = (process.env.OWNER_EMAILS ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  if (allowed.length === 0) return true;
  return allowed.includes(email.toLowerCase());
}

// Where to land after sign-in: a path on this site only. Parsed with URL so tricks
// like "//evil.com", "/\evil.com" or "/.//evil.com" can't turn into an open redirect.
export function safeNextPath(next: unknown, origin: string): string {
  if (typeof next !== "string" || !next.startsWith("/")) return "/";
  try {
    const url = new URL(next, origin);
    if (url.origin !== origin || url.pathname.startsWith("//")) return "/";
    return url.pathname + url.search + url.hash;
  } catch {
    return "/";
  }
}

interface ShopContext {
  shop: Shop;
  role: ShopRole;
  email: string;
}

export interface MyShop {
  shop: Shop;
  role: ShopRole;
}

// Every shop the signed-in person belongs to (owned and helping), for the shop switcher.
// Local dev without Supabase reads a synchronous file store and no cookies, so without
// io() Next.js would bake the shop (name, DuitNow QR...) into the static shell at build time.
export async function getMyShops(): Promise<MyShop[]> {
  if (!process.env.SUPABASE_URL) {
    await io();
    return [{ shop: await localDevShop(), role: "owner" }];
  }
  const user = await getSessionUser();
  if (!user) return [];
  const members = await listMemberships(user.email);
  const shops = await Promise.all(members.map((m) => getShopById(m.shop_id)));
  return members.flatMap((m, i) => (shops[i] ? [{ shop: shops[i]!, role: m.role }] : []));
}

// The shop the signed-in person is working in, and their role there; null when they
// belong to no shop yet. Local dev without Supabase: no sign-in, one shop, owner role.
export async function getShopContext(): Promise<ShopContext | null> {
  if (!process.env.SUPABASE_URL) {
    await io(); // see getMyShops: keep the local shop out of the static shell
    return { shop: await localDevShop(), role: "owner", email: "dev@local" };
  }
  const user = await getSessionUser();
  if (!user) return null;
  const members = await listMemberships(user.email);
  if (members.some((m) => !m.user_id)) await linkMemberUser(user.email, user.id);
  const chosen = (await cookies()).get(CURRENT_SHOP_COOKIE)?.value;
  const member = pickCurrentShop(members, chosen);
  if (!member) return null;
  const shop = await getShopById(member.shop_id);
  if (!shop) return null;
  return { shop, role: member.role, email: user.email };
}

type ShopGuard = { ok: true; ctx: ShopContext } | { ok: false; res: NextResponse };

// Guard for owner-side route handlers. Every owner API gets its shop from here,
// never from the request body, so one shop can never read or write another's data.
//  401: not signed in · 409 no_shop: signed in but shop not set up · 403: role not allowed
export async function requireShop(action?: string): Promise<ShopGuard> {
  if (process.env.SUPABASE_URL) {
    const user = await getSessionUser();
    if (!user) {
      return { ok: false, res: NextResponse.json({ error: (await routeT()).t.errors.ownerLoginRequired }, { status: 401 }) };
    }
  }
  const ctx = await getShopContext();
  if (!ctx) {
    return {
      ok: false,
      res: NextResponse.json({ error: (await routeT()).t.errors.setupShopFirst, code: "no_shop" }, { status: 409 }),
    };
  }
  if (action && !canDo(ctx.role, action)) {
    return {
      ok: false,
      res: NextResponse.json({ error: (await routeT()).t.errors.ownerOnly }, { status: 403 }),
    };
  }
  return { ok: true, ctx };
}
