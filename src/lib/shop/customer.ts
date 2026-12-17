import "server-only";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getTenant } from "@/lib/tenant";

export type CustomerProfile = {
  id: string;
  user_id: string;
  full_name: string;
  phone: string;
  email: string;
};

export async function getCurrentCustomer(): Promise<{
  id: string;
  email: string;
  fullName: string;
  phone: string;
  loyaltyPoints: number;
} | null> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const tenant = await getTenant();
  if (!tenant) return null;

  const adminClient = createAdminClient();

  // 1. If this user is a platform admin, NEVER expose them as a customer
  const { data: platformAdmin } = await adminClient
    .from("platform_admins")
    .select("user_id")
    .eq("user_id", user.id)
    .maybeSingle();

  if (platformAdmin) {
    return null;
  }

  // 2. If this authenticated user is a store staff member or owner, DO NOT auto-connect as a customer
  const { data: staffMember } = await adminClient
    .from("tenant_members")
    .select("role")
    .eq("tenant_id", tenant.id)
    .eq("user_id", user.id)
    .maybeSingle();

  if (staffMember) {
    return null;
  }

  // 2. Only return a customer if an explicit profile exists in the customers table for this shop with this user_id
  const { data: profile } = await adminClient
    .from("customers")
    .select("id, full_name, phone, email, loyalty_points")
    .eq("tenant_id", tenant.id)
    .eq("user_id", user.id)
    .maybeSingle();

  if (!profile) {
    return null;
  }

  return {
    id: profile.id,
    email: profile.email || user.email || "",
    fullName: profile.full_name,
    phone: profile.phone || "",
    loyaltyPoints: profile.loyalty_points ?? 0,
  };
}
