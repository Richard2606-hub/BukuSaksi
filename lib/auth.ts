// Supabase server client for owner auth (magic link) and data access.
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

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
  return { email: data.user.email };
}
