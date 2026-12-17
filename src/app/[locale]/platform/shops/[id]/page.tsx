import "server-only";
import { notFound } from "next/navigation";
import { requirePlatformAdmin } from "@/lib/platform/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { ManageShopClient } from "./ManageShopClient";

export default async function ManageShopPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requirePlatformAdmin();
  const { id } = await params;

  const admin = createAdminClient();

  const [{ data: tenant }, { data: features }, { data: domains }] = await Promise.all([
    admin
      .from("tenants")
      .select("id, slug, name, is_active, default_locale, locales, currency, created_at, email")
      .eq("id", id)
      .maybeSingle(),
    admin
      .from("tenant_features")
      .select("feature, enabled, expires_at")
      .eq("tenant_id", id),
    admin
      .from("tenant_domains")
      .select("id, domain, is_verified, verification_token, created_at")
      .eq("tenant_id", id)
      .order("created_at"),
  ]);

  if (!tenant) notFound();

  // Fetch owner (first tenant_member with role = owner)
  const { data: ownerMember } = await admin
    .from("tenant_members")
    .select("user_id")
    .eq("tenant_id", id)
    .eq("role", "owner")
    .maybeSingle();

  let ownerEmail = "—";
  if (ownerMember) {
    const { data: authUser } = await admin.auth.admin.getUserById(ownerMember.user_id);
    ownerEmail = authUser?.user?.email ?? "—";
  }

  return (
    <ManageShopClient
      tenant={{ ...tenant, ownerEmail }}
      features={features ?? []}
      domains={domains ?? []}
    />
  );
}

