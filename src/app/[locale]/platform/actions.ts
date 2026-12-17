"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { requirePlatformAdmin } from "@/lib/platform/session";
import { logAudit } from "@/lib/audit";

// ── Audit helper wrapper (maps platform fields to logAudit signature) ─────────
function platformAudit(
  userId: string,
  tenantId: string,
  action: string,
  entity: string,
  entityId: string,
  diff?: unknown
) {
  return logAudit({ tenantId, actorId: userId, action, entity, entityId, diff });
}

// ── Validation schemas ────────────────────────────────────────────────────────

const domainSchema = z
  .string()
  .toLowerCase()
  .trim()
  .min(4)
  .max(253)
  .regex(
    /^[a-z0-9]([a-z0-9\-]{0,61}[a-z0-9])?(\.[a-z0-9]([a-z0-9\-]{0,61}[a-z0-9])?)+$/,
    "Invalid domain format"
  )
  .refine((d) => !d.includes("localhost"), "Reserved hostname");

const createShopSchema = z.object({
  name: z.string().trim().min(2).max(120),
  slug: z
    .string()
    .toLowerCase()
    .trim()
    .min(2)
    .max(63)
    .regex(/^[a-z0-9][a-z0-9\-]*[a-z0-9]$/, "Slug: lowercase letters, numbers and hyphens only"),
  ownerEmail: z.string().trim().email().max(254),
  locale: z.enum(["fr", "ar", "en"]).default("fr"),
  currency: z.string().default("TND"),
});

const featureFlagSchema = z.object({
  tenantId: z.string().uuid(),
  feature: z.string().trim().min(1).max(60),
  enabled: z.boolean(),
  expiresAt: z.string().datetime().optional().nullable(),
});

// ── Actions ──────────────────────────────────────────────────────────────────

export async function createShopAction(input: unknown) {
  const { userId } = await requirePlatformAdmin();
  const parsed = createShopSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "validation" as const };

  const { name, slug, ownerEmail, locale, currency } = parsed.data;
  const admin = createAdminClient();

  // Check slug uniqueness
  const { data: existing } = await admin.from("tenants").select("id").eq("slug", slug).maybeSingle();
  if (existing) return { ok: false, error: "slug_taken" as const };

  // Find or create owner auth user
  const { data: userList } = await admin.auth.admin.listUsers();
  const existingUser = (userList?.users ?? []).find(
    (u) => u.email?.toLowerCase() === ownerEmail.toLowerCase()
  );

  let ownerId: string;
  if (existingUser) {
    ownerId = existingUser.id;
  } else {
    // Create user with a random temp password — they'll reset it on first login
    const tempPassword = `Shop${Math.random().toString(36).slice(2, 10)}!`;
    const { data: newUser, error: createErr } = await admin.auth.admin.createUser({
      email: ownerEmail,
      password: tempPassword,
      email_confirm: true,
    });
    if (createErr || !newUser?.user) {
      return { ok: false, error: "failed" as const };
    }
    ownerId = newUser.user.id;
  }

  // Create the tenant
  const { data: tenant, error: tenantErr } = await admin
    .from("tenants")
    .insert({
      name,
      slug,
      default_locale: locale,
      locales: [locale],
      currency,
      is_active: true,
    })
    .select("id")
    .single();

  if (tenantErr || !tenant) return { ok: false, error: "failed" as const };

  // Add owner to tenant_members
  await admin.from("tenant_members").insert({
    tenant_id: tenant.id,
    user_id: ownerId,
    role: "owner",
  });

  // Seed default content
  await admin.rpc("seed_new_tenant", {
    p_tenant_id: tenant.id,
    p_owner_id: ownerId,
  });

  // Audit
  await logAudit({
    tenantId: tenant.id,
    actorId: userId,
    action: "platform.create_shop",
    entity: "tenant",
    entityId: tenant.id,
    diff: { name, slug, ownerEmail },
  });

  revalidatePath("/platform");
  return { ok: true, tenantId: tenant.id };
}

export async function toggleShopStatusAction(tenantId: string, isActive: boolean) {
  const { userId } = await requirePlatformAdmin();
  const tid = z.string().uuid().safeParse(tenantId);
  if (!tid.success) return { ok: false };

  const admin = createAdminClient();
  await admin.from("tenants").update({ is_active: isActive }).eq("id", tenantId);

  await logAudit({
    tenantId,
    actorId: userId,
    action: isActive ? "platform.activate_shop" : "platform.suspend_shop",
    entity: "tenant",
    entityId: tenantId,
    diff: {},
  });

  revalidatePath("/platform");
  return { ok: true };
}

export async function upsertFeatureFlagAction(input: unknown) {
  const { userId } = await requirePlatformAdmin();
  const parsed = featureFlagSchema.safeParse(input);
  if (!parsed.success) return { ok: false };

  const { tenantId, feature, enabled, expiresAt } = parsed.data;
  const admin = createAdminClient();

  await admin.from("tenant_features").upsert(
    { tenant_id: tenantId, feature, enabled, expires_at: expiresAt ?? null },
    { onConflict: "tenant_id,feature" }
  );

  await logAudit({
    tenantId,
    actorId: userId,
    action: "platform.set_feature_flag",
    entity: "tenant_features",
    entityId: tenantId,
    diff: { feature, enabled, expiresAt },
  });

  revalidatePath(`/platform/shops/${tenantId}`);
  return { ok: true };
}

export async function addDomainAction(tenantId: string, domain: string) {
  const { userId } = await requirePlatformAdmin();
  const tidParsed = z.string().uuid().safeParse(tenantId);
  const domainParsed = domainSchema.safeParse(domain);
  if (!tidParsed.success || !domainParsed.success) return { ok: false, error: "validation" as const };

  const admin = createAdminClient();
  const { data, error } = await admin
    .from("tenant_domains")
    .insert({ tenant_id: tenantId, domain: domainParsed.data })
    .select("id, verification_token")
    .single();

  if (error) return { ok: false, error: "domain_exists" as const };

  await logAudit({
    tenantId,
    actorId: userId,
    action: "platform.add_domain",
    entity: "tenant_domains",
    entityId: data.id,
    diff: { domain: domainParsed.data },
  });

  revalidatePath(`/platform/shops/${tenantId}`);
  return { ok: true, verificationToken: data.verification_token };
}

export async function verifyDomainAction(domainId: string) {
  const { userId } = await requirePlatformAdmin();
  const admin = createAdminClient();

  const { data: row } = await admin
    .from("tenant_domains")
    .select("id, tenant_id, domain, verification_token")
    .eq("id", domainId)
    .maybeSingle();
  if (!row) return { ok: false, error: "not_found" as const };

  // Mark as verified (manual verification by platform admin — no DNS lookup needed)
  await admin
    .from("tenant_domains")
    .update({ is_verified: true })
    .eq("id", domainId);

  await logAudit({
    tenantId: row.tenant_id,
    actorId: userId,
    action: "platform.verify_domain",
    entity: "tenant_domains",
    entityId: domainId,
    diff: { domain: row.domain },
  });

  revalidatePath(`/platform/shops/${row.tenant_id}`);
  return { ok: true };
}

export async function removeDomainAction(domainId: string) {
  const { userId } = await requirePlatformAdmin();
  const admin = createAdminClient();

  const { data: row } = await admin
    .from("tenant_domains")
    .select("tenant_id, domain")
    .eq("id", domainId)
    .maybeSingle();
  if (!row) return { ok: false };

  await admin.from("tenant_domains").delete().eq("id", domainId);

  await logAudit({
    tenantId: row.tenant_id,
    actorId: userId,
    action: "platform.remove_domain",
    entity: "tenant_domains",
    entityId: domainId,
    diff: { domain: row.domain },
  });

  revalidatePath(`/platform/shops/${row.tenant_id}`);
  return { ok: true };
}
