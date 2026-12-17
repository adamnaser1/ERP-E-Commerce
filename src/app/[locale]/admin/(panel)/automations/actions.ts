"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/admin/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { logAudit } from "@/lib/audit";
import { runTenantAutomations } from "@/lib/automations/engine";

const toggleSchema = z.object({
  ruleId: z.string().uuid(),
  isEnabled: z.boolean(),
});

const configSchema = z.object({
  ruleId: z.string().uuid(),
  config: z.record(z.string(), z.number().int().min(0).max(1000)),
});

export async function toggleAutomationRuleAction(ruleId: string, isEnabled: boolean) {
  const { tenant, userId } = await requireAdmin(["owner", "admin"]);
  const parsed = toggleSchema.parse({ ruleId, isEnabled });
  const admin = createAdminClient();

  const { error } = await admin
    .from("automation_rules")
    .update({ is_enabled: parsed.isEnabled, updated_at: new Date().toISOString() })
    .eq("id", parsed.ruleId)
    .eq("tenant_id", tenant.id);

  if (error) return { ok: false, error: error.message };

  await logAudit({
    tenantId: tenant.id,
    actorId: userId,
    action: parsed.isEnabled ? "automation.enable" : "automation.disable",
    entity: "automation_rule",
    entityId: parsed.ruleId,
  });

  revalidatePath("/[locale]/admin/automations", "page");
  return { ok: true };
}

export async function updateAutomationConfigAction(
  ruleId: string,
  config: Record<string, number>
) {
  const { tenant, userId } = await requireAdmin(["owner", "admin"]);
  const parsed = configSchema.parse({ ruleId, config });
  const admin = createAdminClient();

  const { error } = await admin
    .from("automation_rules")
    .update({ config: parsed.config, updated_at: new Date().toISOString() })
    .eq("id", parsed.ruleId)
    .eq("tenant_id", tenant.id);

  if (error) return { ok: false, error: error.message };

  await logAudit({
    tenantId: tenant.id,
    actorId: userId,
    action: "automation.update_config",
    entity: "automation_rule",
    entityId: parsed.ruleId,
    diff: parsed.config,
  });

  revalidatePath("/[locale]/admin/automations", "page");
  return { ok: true };
}

export async function runAutomationNowAction(ruleKey?: string) {
  const { tenant, userId } = await requireAdmin(["owner", "admin"]);

  const results = await runTenantAutomations(tenant.id, "manual", ruleKey);

  await logAudit({
    tenantId: tenant.id,
    actorId: userId,
    action: "automation.manual_run",
    entity: "automation_rule",
    diff: { ruleKey: ruleKey ?? "all_enabled", results },
  });

  revalidatePath("/[locale]/admin/automations", "page");
  return { ok: true, results };
}
