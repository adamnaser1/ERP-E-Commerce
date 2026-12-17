import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/admin/session";
import { getPurchaseOrder, listGoodsReceipts } from "@/lib/erp/purchasing";
import { ReceiveOrderClient } from "./ReceiveOrderClient";

interface Props {
  params: Promise<{ id: string }>;
}

export default async function ReceiveOrderPage({ params }: Props) {
  const { id } = await params;
  const { tenant } = await requireAdmin(["owner", "admin", "staff"]);

  const [order, receipts] = await Promise.all([
    getPurchaseOrder(tenant.id, id),
    listGoodsReceipts(tenant.id, id),
  ]);

  if (!order) notFound();

  return <ReceiveOrderClient order={order} existingReceipts={receipts} />;
}

