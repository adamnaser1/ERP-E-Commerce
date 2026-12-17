import { notFound } from "next/navigation";
import { getTenant } from "@/lib/tenant";
import { OrderTrackingClient } from "./OrderTrackingClient";

export default async function OrderTrackingPage({
  searchParams,
}: {
  searchParams: Promise<{ order?: string; phone?: string }>;
}) {
  const tenant = await getTenant();
  if (!tenant) notFound();

  const { order, phone } = await searchParams;

  return (
    <OrderTrackingClient
      shopName={tenant.name}
      currency={tenant.currency}
      initialOrder={order}
      initialPhone={phone}
    />
  );
}

