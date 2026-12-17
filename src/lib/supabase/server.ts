import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

// Per-request client for Server Components, Server Actions, Route Handlers.
// Runs as the logged-in user (or anon), so RLS applies.
export async function createClient() {
  const cookieStore = await cookies();
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll: () => cookieStore.getAll(),
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
          } catch {
            // Server Components can't write cookies. Safe to ignore: proxy.ts refreshes the session.
          }
        },
      },
    },
  );
}
