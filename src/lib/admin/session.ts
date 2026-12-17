import "server-only";
import { notFound } from "next/navigation";
import { getLocale } from "next-intl/server";
import { redirect } from "@/i18n/navigation";
import { createClient } from "@/lib/supabase/server";
import { withTransientRetry } from "@/lib/supabase/retry";
import { getTenant } from "@/lib/tenant";

export type Role = "owner" | "admin" | "staff" | "cashier" | "accountant";

export const ALL_ROLES: Role[] = ["owner", "admin", "staff", "cashier", "accountant"];

/**
 * Call this at the top of EVERY admin page AND EVERY Server Action.
 * Checks: logged in -> MFA (aal2) -> member of THIS tenant -> allowed role.
 */
export async function requireAdmin(roles: Role[] = ALL_ROLES) {
  const locale = await getLocale();
  const supabase = await createClient();

  const { data } = await supabase.auth.getClaims(); // verifies the JWT signature
  const claims = data?.claims as { sub?: string; aal?: string } | undefined;
  if (!claims?.sub) return redirect({ href: "/admin/login", locale });
  if (claims.aal !== "aal2") return redirect({ href: "/admin/mfa", locale });

  const tenant = await getTenant();
  if (!tenant) notFound();

  const { data: member } = await withTransientRetry(() =>
    supabase
      .from("tenant_members")
      .select("role")
      .eq("tenant_id", tenant.id)
      .eq("user_id", claims.sub)
      .maybeSingle(),
  );

  // Not a member of this shop (or wrong role): behave as if the page does not exist.
  if (!member || !roles.includes(member.role as Role)) notFound();

  return { supabase, userId: claims.sub, tenant, role: member.role as Role, locale };
}
