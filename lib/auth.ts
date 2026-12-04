// Supabase server client for owner auth (magic link) and data access.
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";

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
              // set from a Server Component is fine to ignore (middleware refreshes)
            }
          }
        },
      },
    }
  );
}

export async function getOwner(): Promise<{ email: string } | null> {
  if (!process.env.SUPABASE_URL) return null;
  const supabase = supabaseServer();
  const { data } = await supabase.auth.getUser();
  if (!data.user?.email) return null;
  if (!isAllowedOwner(data.user.email)) return null;
  return { email: data.user.email };
}

// OWNER_EMAILS: comma-separated allowlist. When unset, any signed-in email counts
// (single-owner setups); when set, only listed emails may sign in or act as owner.
export function isAllowedOwner(email: string): boolean {
  const allowed = (process.env.OWNER_EMAILS ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  if (allowed.length === 0) return true;
  return allowed.includes(email.toLowerCase());
}

// Guard for owner-only route handlers. Returns a 401 JSON response when there
// is no signed-in (and allowlisted) owner; otherwise returns null and the
// handler proceeds. Public endpoints (/api/confirm, /api/auth/*) skip this.
export async function requireOwner(): Promise<NextResponse | null> {
  // Local dev without Supabase: auth stays disabled, as before.
  if (!process.env.SUPABASE_URL) return null;
  const owner = await getOwner();
  if (!owner) {
    return NextResponse.json({ error: "Log masuk pemilik diperlukan." }, { status: 401 });
  }
  return null;
}
