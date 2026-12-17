import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getTenant } from "@/lib/tenant";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const orderId = url.searchParams.get("orderId");
  if (!orderId) {
    return NextResponse.json({ error: "missing orderId" }, { status: 400 });
  }

  const tenant = await getTenant();
  if (!tenant) {
    return NextResponse.json({ error: "unknown shop" }, { status: 404 });
  }

  const { data: order, error } = await createAdminClient()
    .from("orders")
    .select("id, payment_status, status, payment_method, order_number")
    .eq("id", orderId)
    .eq("tenant_id", tenant.id)
    .maybeSingle();

  if (error || !order) {
    return NextResponse.json({ error: "order not found" }, { status: 404 });
  }

  return NextResponse.json({
    paymentStatus: order.payment_status,
    orderStatus: order.status,
    paymentMethod: order.payment_method,
    orderNumber: order.order_number,
  });
}

