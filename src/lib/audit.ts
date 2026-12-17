import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";

// audit_log has NO insert policy for users: only the server (service role) can write to it,
// so nobody can forge or erase entries from the browser.
export async function logAudit(e: {
  tenantId: string;
  actorId: string;
  actorType?: "user" | "ai" | "system";
  action: string;
  entity?: string;
  entityId?: string;
  diff?: unknown;
}) {
  const { error } = await createAdminClient().from("audit_log").insert({
    tenant_id: e.tenantId,
    actor_id: e.actorId,
    actor_type: e.actorType ?? "user",
    action: e.action,
    entity: e.entity,
    entity_id: e.entityId,
    diff: e.diff ?? null,
  });
  if (error) console.error("audit_log insert failed", error.message);
}
