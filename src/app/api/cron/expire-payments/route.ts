import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { logAudit } from "@/lib/audit";

export async function GET(req: Request) {
  // Check authorization token
  const authHeader = req.headers.get("authorization");
  const expectedAuth = `Bearer ${process.env.CRON_SECRET}`;

  if (!process.env.CRON_SECRET || authHeader !== expectedAuth) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const admin = createAdminClient();

  // Find unpaid online orders created more than 30 minutes ago (or older than 15 mins)
  const cutoff = new Date(Date.now() - 30 * 60 * 1000).toISOString();

  const { data: expiredOrders, error } = await admin
    .from("orders")
    .select("id, tenant_id, order_number, payment_method, created_at")
    .neq("payment_method", "cod")
    .eq("payment_status", "pending")
    .eq("status", "pending")
    .lt("created_at", cutoff);

  if (error) {
    console.error("expire-payments query failed:", error.message);
    return NextResponse.json({ error: "query failed" }, { status: 500 });
  }

  let count = 0;
  for (const o of expiredOrders || []) {
    const { data: success, error: rpcErr } = await admin.rpc("expire_unpaid_order", {
      p_tenant: o.tenant_id,
      p_order: o.id,
    });

    if (rpcErr) {
      console.error(`Failed to expire order ${o.id}:`, rpcErr.message);
      continue;
    }

    if (success) {
      count++;
      await logAudit({
        tenantId: o.tenant_id,
        actorId: "system",
        actorType: "system",
        action: "order.expired_payment",
        entity: "order",
        entityId: o.id,
        diff: { order_number: o.order_number, payment_method: o.payment_method },
      });
    }
  }

  return NextResponse.json({ ok: true, expiredCount: count });
}

export async function POST(req: Request) {
  return GET(req);
}

