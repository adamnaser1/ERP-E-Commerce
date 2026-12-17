import "server-only";
import { cache } from "react";
import { headers } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { withTransientRetry } from "@/lib/supabase/retry";

export type Storefront = {
  id: string;
  name: string;
  currency: string;
  default_locale: string;
  locales: string[];
  theme: { tokens: unknown; logo_url: string | null; favicon_url: string | null };
};

// Strict normalization: lowercase, drop port, handle IPv6 localhost, allow only valid hostname characters.
export function normalizeHost(raw: string | null): string | null {
  if (!raw) return null;
  let host = raw.toLowerCase().trim();

  // Handle IPv6 localhost e.g. [::1]:3000 or ::1
  if (host.startsWith("[") || host.includes("::") || host === "127.0.0.1") {
    return "localhost";
  }

  // Strip port from IPv4 / domain (e.g. localhost:3000 or demo.yourplatform.com:3000)
  if (host.includes(":")) {
    host = host.split(":")[0].trim();
  }

  return /^[a-z0-9.-]{1,253}$/.test(host) ? host : null;
}

// Resolves the tenant from the request's Host header, once per request (React cache).
// The host is only ever used as a lookup key against the database; unknown host => null => 404.
export const getTenant = cache(async (): Promise<Storefront | null> => {
  let host = normalizeHost((await headers()).get("host"));
  if (!host) return null;

  // Local development: map localhost or 127.0.0.1 to a demo tenant.
  if ((host === "localhost" || host === "127.0.0.1") && process.env.DEV_TENANT_SLUG) {
    host = `${process.env.DEV_TENANT_SLUG}.yourplatform.com`; // keep in sync with get_storefront() in the SQL
  }

  const supabase = await createClient();
  const { data, error } = await withTransientRetry(() =>
    supabase.rpc("get_storefront", { p_host: host }),
  );
  if (error || !data) return null;
  return data as Storefront;
});
