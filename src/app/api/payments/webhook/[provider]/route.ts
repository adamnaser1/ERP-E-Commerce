import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getProviderAdapter } from "@/lib/payments/registry";
import { logAudit } from "@/lib/audit";

export async function GET(
  req: Request,
  { params }: { params: Promise<{ provider: string }> }
) {
  const { provider } = await params;
  const url = new URL(req.url);
  const tenantId = url.searchParams.get("tenant");

  if (!tenantId) {
    return NextResponse.json({ error: "missing tenant" }, { status: 400 });
  }

  try {
    const adapter = await getProviderAdapter(tenantId, provider);
    if (!adapter) {
      return NextResponse.json({ error: "provider not configured" }, { status: 400 });
    }

    // Parse webhook to extract provider reference
    const providerRef = await adapter.parseWebhook(req);

    // Re-fetch status directly from provider API using private credentials
    // This provides cryptographic server-to-server verification without relying on webhook signature alone
    const verified = await adapter.verify(providerRef);

    const admin = createAdminClient();

    // Query payment record
    const { data: payment, error: pErr } = await admin
      .from("payments")
      .select("id, status, amount_millimes, order_id")
      .eq("tenant_id", tenantId)
      .eq("provider", provider)
      .eq("provider_ref", providerRef)
      .maybeSingle();

    if (pErr || !payment) {
      console.warn(`Webhook received for unknown payment ref: ${providerRef}`);
      return NextResponse.json({ ok: true, ignored: true });
    }

    // Idempotency: If already marked as paid, return 200 without changes
    if (payment.status === "paid") {
      return NextResponse.json({ ok: true, already_processed: true });
    }

    // Fraud prevention: verify that provider amount matches order amount
    if (verified.status === "paid" && verified.amountMillimes !== payment.amount_millimes) {
      console.error(
        `Amount mismatch fraud alert: expected ${payment.amount_millimes}, received ${verified.amountMillimes}`
      );
      await admin
        .from("payments")
        .update({
          status: "failed",
          raw_payload: {
            fraud_detected: true,
            expected_millimes: payment.amount_millimes,
            received_millimes: verified.amountMillimes,
            checked_at: new Date().toISOString(),
          },
        })
        .eq("id", payment.id)
        .eq("tenant_id", tenantId);

      await admin
        .from("orders")
        .update({ payment_status: "failed" })
        .eq("id", payment.order_id)
        .eq("tenant_id", tenantId);

      return NextResponse.json({ error: "amount mismatch" }, { status: 400 });
    }

    // Map verified status to database enum
    const dbStatus =
      verified.status === "paid" ? "paid" : verified.status === "failed" ? "failed" : "pending";

    if (dbStatus !== "pending") {
      await admin
        .from("payments")
        .update({
          status: dbStatus,
          raw_payload: {
            verified_at: new Date().toISOString(),
            provider_status: verified.status,
          },
        })
        .eq("id", payment.id)
        .eq("tenant_id", tenantId);

      await admin
        .from("orders")
        .update({ payment_status: dbStatus })
        .eq("id", payment.order_id)
        .eq("tenant_id", tenantId);

      await logAudit({
        tenantId,
        actorId: "system",
        actorType: "system",
        action: `payment.${dbStatus}`,
        entity: "payment",
        entityId: payment.id,
        diff: { provider, providerRef, status: dbStatus },
      });
    }

    return NextResponse.json({ ok: true, status: dbStatus });
  } catch (err) {
    console.error("Webhook processing error:", err);
    return NextResponse.json({ error: "webhook processing failed" }, { status: 500 });
  }
}

// Support POST as well if webhook providers post payloads
export async function POST(
  req: Request,
  props: { params: Promise<{ provider: string }> }
) {
  return GET(req, props);
}

