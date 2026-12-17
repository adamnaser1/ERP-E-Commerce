"use server";
import { createAdminClient } from "@/lib/supabase/admin";
import { logAudit } from "@/lib/audit";

export async function simulatePaymentAction(input: {
  orderId: string;
  ref: string;
  outcome: "success" | "failed";
  tenantId?: string;
}): Promise<{ ok: boolean }> {
  const admin = createAdminClient();

  const newStatus = input.outcome === "success" ? "paid" : "failed";

  // Update payment row
  const { data: payment } = await admin
    .from("payments")
    .update({
      status: newStatus,
      raw_payload: {
        simulated: true,
        simulation_outcome: input.outcome,
        timestamp: new Date().toISOString(),
      },
    })
    .eq("provider_ref", input.ref)
    .select("tenant_id")
    .maybeSingle();

  // Update order payment_status
  await admin
    .from("orders")
    .update({ payment_status: newStatus })
    .eq("id", input.orderId);

  if (payment?.tenant_id) {
    await logAudit({
      tenantId: payment.tenant_id,
      actorId: "simulator",
      actorType: "system",
      action: `payment.simulated_${newStatus}`,
      entity: "payment",
      diff: { ref: input.ref, outcome: input.outcome },
    });
  }

  return { ok: true };
}

