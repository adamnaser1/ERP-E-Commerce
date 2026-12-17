import "server-only";
import { notFound } from "next/navigation";
import { getLocale } from "next-intl/server";
import { redirect } from "@/i18n/navigation";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * requirePlatformAdmin — protects the /platform area.
 * Checks: logged in → MFA (aal2) → row in platform_admins.
 * Shop owners/admins can NOT access this area.
 */
export async function requirePlatformAdmin() {
  const locale = await getLocale();
  const supabase = await createClient();

  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims as { sub?: string; aal?: string } | undefined;

  if (!claims?.sub) return redirect({ href: "/admin/login", locale });
  if (claims.aal !== "aal2") return redirect({ href: "/admin/mfa", locale });

  // platform_admins has no RLS policy readable by authenticated users →
  // must use service_role client to check membership.
  const { data: row } = await createAdminClient()
    .from("platform_admins")
    .select("user_id")
    .eq("user_id", claims.sub)
    .maybeSingle();

  if (!row) notFound(); // not a platform admin → behave as not found

  return { userId: claims.sub, locale };
}

