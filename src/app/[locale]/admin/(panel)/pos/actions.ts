"use server";
import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/admin/session";
import { logAudit } from "@/lib/audit";
import {
  openCashSession,
  recordCashMovement,
  closeCashSession,
  createPosSale,
  refundPosSale,
  holdPosTicket,
  deleteHeldPosTicket,
  updateCustomerCreditLimit,
  receiveCustomerCreditPayment,
  getSessionZReport,
} from "@/lib/erp/pos";
import {
  type PaymentMethod,
  type PosSaleItemInput,
  type PosPaymentInput,
} from "@/lib/erp/pos-types";

export async function openSessionAction(input: {
  registerId: string;
  openingFloatMillimes: number;
  denominations?: Record<string, number>;
}) {
  const { tenant, userId } = await requireAdmin(["owner", "admin", "staff", "cashier"]);
  try {
    const sessionId = await openCashSession(tenant.id, {
      registerId: input.registerId,
      openingFloatMillimes: input.openingFloatMillimes,
      denominations: input.denominations,
      actorId: userId,
    });

    await logAudit({
      tenantId: tenant.id,
      actorId: userId,
      action: "pos.session.open",
      entity: "cash_session",
      entityId: sessionId,
      diff: { registerId: input.registerId, openingFloat: input.openingFloatMillimes },
    });

    revalidatePath("/admin/pos");
    revalidatePath("/admin/pos/sessions");
    return { ok: true, sessionId };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Erreur lors de l'ouverture de caisse";
    return { ok: false, error: msg };
  }
}

export async function recordCashMovementAction(input: {
  sessionId: string;
  type: "cash_in" | "cash_out";
  amountMillimes: number;
  reason: string;
}) {
  const { tenant, userId } = await requireAdmin(["owner", "admin", "staff", "cashier"]);
  try {
    const txId = await recordCashMovement(tenant.id, {
      sessionId: input.sessionId,
      type: input.type,
      amountMillimes: input.amountMillimes,
      reason: input.reason,
      actorId: userId,
    });

    await logAudit({
      tenantId: tenant.id,
      actorId: userId,
      action: input.type === "cash_in" ? "pos.cash_in" : "pos.cash_out",
      entity: "cash_transaction",
      entityId: txId,
      diff: { amount: input.amountMillimes, reason: input.reason },
    });

    revalidatePath("/admin/pos");
    revalidatePath("/admin/pos/sessions");
    return { ok: true, txId };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Erreur de mouvement de caisse";
    return { ok: false, error: msg };
  }
}

export async function closeSessionAction(input: {
  sessionId: string;
  countedCashMillimes: number;
  denominations?: Record<string, number>;
  notes?: string;
  managerApproved?: boolean;
}) {
  const { tenant, userId, role } = await requireAdmin(["owner", "admin", "staff", "cashier"]);
  try {
    // If current actor is owner or admin, they can act as manager
    const managerId =
      role === "owner" || role === "admin"
        ? userId
        : input.managerApproved
        ? userId
        : undefined;

    const res = await closeCashSession(tenant.id, {
      sessionId: input.sessionId,
      countedCashMillimes: input.countedCashMillimes,
      denominations: input.denominations,
      notes: input.notes,
      actorId: userId,
      managerId,
    });

    await logAudit({
      tenantId: tenant.id,
      actorId: userId,
      action: "pos.session.close",
      entity: "cash_session",
      entityId: input.sessionId,
      diff: {
        counted: input.countedCashMillimes,
        difference: res.differenceMillimes,
      },
    });

    revalidatePath("/admin/pos");
    revalidatePath("/admin/pos/sessions");
    return { ok: true, ...res };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Erreur lors de la clôture de caisse";
    return { ok: false, error: msg };
  }
}

export async function createSaleAction(input: {
  registerId: string;
  sessionId: string;
  items: PosSaleItemInput[];
  payments: PosPaymentInput[];
  customerId?: string;
  discountMillimes?: number;
  discountReason?: string;
  idempotencyKey?: string;
  managerApproved?: boolean;
}) {
  const { tenant, userId, role } = await requireAdmin(["owner", "admin", "staff", "cashier"]);
  try {
    const managerId =
      role === "owner" || role === "admin"
        ? userId
        : input.managerApproved
        ? userId
        : undefined;

    const res = await createPosSale(tenant.id, {
      registerId: input.registerId,
      sessionId: input.sessionId,
      items: input.items,
      payments: input.payments,
      customerId: input.customerId,
      discountMillimes: input.discountMillimes,
      discountReason: input.discountReason,
      idempotencyKey: input.idempotencyKey,
      actorId: userId,
      managerId,
    });

    await logAudit({
      tenantId: tenant.id,
      actorId: userId,
      action: "pos.sale.create",
      entity: "order",
      entityId: res.orderId,
      diff: {
        receiptNumber: res.receiptNumber,
        totalTtc: res.totalTtcMillimes,
        itemsCount: input.items.length,
      },
    });

    revalidatePath("/admin/pos");
    revalidatePath("/admin/orders");
    revalidatePath("/admin/inventory");
    return { ok: true, sale: res };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Erreur lors de la validation de la vente";
    return { ok: false, error: msg };
  }
}

export async function refundSaleAction(input: {
  orderId: string;
  sessionId: string;
  items: PosSaleItemInput[];
  reason: string;
  restock?: boolean;
  refundMethod?: "cash" | "card";
  managerApproved?: boolean;
}) {
  const { tenant, userId, role } = await requireAdmin(["owner", "admin", "staff", "cashier"]);
  try {
    const managerId =
      role === "owner" || role === "admin"
        ? userId
        : input.managerApproved
        ? userId
        : undefined;

    const res = await refundPosSale(tenant.id, {
      orderId: input.orderId,
      sessionId: input.sessionId,
      items: input.items,
      reason: input.reason,
      restock: input.restock,
      refundMethod: input.refundMethod,
      actorId: userId,
      managerId,
    });

    await logAudit({
      tenantId: tenant.id,
      actorId: userId,
      action: "pos.sale.refund",
      entity: "order",
      entityId: input.orderId,
      diff: {
        refundAmount: res.refundAmountMillimes,
        restocked: res.restocked,
        reason: input.reason,
      },
    });

    revalidatePath("/admin/pos");
    revalidatePath("/admin/orders");
    revalidatePath("/admin/inventory");
    return { ok: true, refund: res };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Erreur lors du remboursement";
    return { ok: false, error: msg };
  }
}

export async function holdTicketAction(input: {
  registerId: string;
  ticketName: string;
  customerId?: string;
  items: unknown;
}) {
  const { tenant, userId } = await requireAdmin(["owner", "admin", "staff", "cashier"]);
  try {
    const ticketId = await holdPosTicket(tenant.id, {
      registerId: input.registerId,
      ticketName: input.ticketName,
      customerId: input.customerId,
      items: input.items,
      actorId: userId,
    });

    revalidatePath("/admin/pos");
    return { ok: true, ticketId };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Erreur lors de la mise en attente";
    return { ok: false, error: msg };
  }
}

export async function deleteHeldTicketAction(ticketId: string) {
  const { tenant } = await requireAdmin(["owner", "admin", "staff", "cashier"]);
  try {
    await deleteHeldPosTicket(tenant.id, ticketId);
    revalidatePath("/admin/pos");
    return { ok: true };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Erreur lors de la suppression du ticket";
    return { ok: false, error: msg };
  }
}

export async function updateCreditLimitAction(customerId: string, limitMillimes: number) {
  const { tenant, userId } = await requireAdmin(["owner", "admin"]);
  try {
    await updateCustomerCreditLimit(tenant.id, customerId, limitMillimes, userId);

    await logAudit({
      tenantId: tenant.id,
      actorId: userId,
      action: "customer.credit_limit.update",
      entity: "customer",
      entityId: customerId,
      diff: { limitMillimes },
    });

    revalidatePath("/admin/pos/credit");
    return { ok: true };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Erreur lors de la mise à jour du plafond";
    return { ok: false, error: msg };
  }
}

export async function receiveCreditPaymentAction(input: {
  customerId: string;
  sessionId?: string;
  amountMillimes: number;
  method?: PaymentMethod;
  reference?: string;
}) {
  const { tenant, userId } = await requireAdmin(["owner", "admin", "staff", "cashier"]);
  try {
    const res = await receiveCustomerCreditPayment(tenant.id, {
      customerId: input.customerId,
      sessionId: input.sessionId,
      amountMillimes: input.amountMillimes,
      method: input.method,
      reference: input.reference,
      actorId: userId,
    });

    await logAudit({
      tenantId: tenant.id,
      actorId: userId,
      action: "pos.credit.payment_received",
      entity: "customer",
      entityId: input.customerId,
      diff: { amount: input.amountMillimes, newBalance: res.newBalanceMillimes },
    });

    revalidatePath("/admin/pos/credit");
    revalidatePath("/admin/pos");
    return { ok: true, payment: res };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Erreur lors de la réception du règlement";
    return { ok: false, error: msg };
  }
}

export async function getZReportAction(sessionId: string) {
  const { tenant } = await requireAdmin(["owner", "admin", "staff", "cashier"]);
  try {
    const report = await getSessionZReport(tenant.id, sessionId);
    return { ok: true, report };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Erreur lors de la génération du rapport Z";
    return { ok: false, error: msg };
  }
}


