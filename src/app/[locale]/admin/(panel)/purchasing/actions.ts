"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/admin/session";
import { logAudit } from "@/lib/audit";
import {
  createSupplier,
  updateSupplier,
  createPurchaseOrder,
  updatePurchaseOrderStatus,
  receiveGoods,
  createSupplierInvoice,
  recordSupplierPayment,
  returnGoodsToSupplier,
  getPurchaseOrder,
  type PurchaseOrderStatus,
  type PaymentMethod,
} from "@/lib/erp/purchasing";
import { createAdminClient } from "@/lib/supabase/admin";

export async function createSupplierAction(formData: FormData) {
  const { tenant, userId } = await requireAdmin(["owner", "admin", "staff"]);
  const name = z.string().trim().min(2, "Le nom est obligatoire").max(120).parse(formData.get("name"));
  const taxId = z.string().trim().max(50).optional().parse(formData.get("taxId") || undefined);
  const contactName = z.string().trim().max(100).optional().parse(formData.get("contactName") || undefined);
  const phone = z.string().trim().max(30).optional().parse(formData.get("phone") || undefined);
  const email = z.string().trim().email().optional().or(z.literal("")).parse(formData.get("email") || undefined);
  const address = z.string().trim().max(300).optional().parse(formData.get("address") || undefined);
  const paymentTermsDays = z.coerce.number().int().min(0).max(365).parse(formData.get("paymentTermsDays") || 30);
  const notes = z.string().trim().max(500).optional().parse(formData.get("notes") || undefined);

  const supplier = await createSupplier(tenant.id, {
    name,
    taxId,
    contactName,
    phone,
    email: email || undefined,
    address,
    paymentTermsDays,
    notes,
  });

  await logAudit({
    tenantId: tenant.id,
    actorId: userId,
    action: "supplier.create",
    entity: "supplier",
    entityId: supplier.id,
    diff: { name, taxId, phone },
  });

  revalidatePath("/admin/purchasing");
  revalidatePath("/admin/purchasing/suppliers");
  return { ok: true, supplier };
}

export async function updateSupplierAction(formData: FormData) {
  const { tenant, userId } = await requireAdmin(["owner", "admin", "staff"]);
  const supplierId = z.string().uuid().parse(formData.get("supplierId"));
  const name = z.string().trim().min(2).max(120).optional().parse(formData.get("name") || undefined);
  const taxId = z.string().trim().max(50).optional().parse(formData.get("taxId") || undefined);
  const contactName = z.string().trim().max(100).optional().parse(formData.get("contactName") || undefined);
  const phone = z.string().trim().max(30).optional().parse(formData.get("phone") || undefined);
  const email = z.string().trim().email().optional().or(z.literal("")).parse(formData.get("email") || undefined);
  const address = z.string().trim().max(300).optional().parse(formData.get("address") || undefined);
  const paymentTermsDays = formData.has("paymentTermsDays")
    ? z.coerce.number().int().min(0).max(365).parse(formData.get("paymentTermsDays"))
    : undefined;
  const notes = z.string().trim().max(500).optional().parse(formData.get("notes") || undefined);

  await updateSupplier(tenant.id, supplierId, {
    name,
    taxId,
    contactName,
    phone,
    email: email || undefined,
    address,
    paymentTermsDays,
    notes,
  });

  await logAudit({
    tenantId: tenant.id,
    actorId: userId,
    action: "supplier.update",
    entity: "supplier",
    entityId: supplierId,
    diff: { name, phone },
  });

  revalidatePath("/admin/purchasing/suppliers");
  return { ok: true };
}

export async function createPurchaseOrderAction(payload: {
  supplierId: string;
  locationId: string;
  expectedDate?: string;
  notes?: string;
  lines: Array<{
    variantId: string;
    qtyOrdered: number;
    unitCostHtMillimes: number;
    taxRatePercent?: number;
  }>;
}) {
  const { tenant, userId } = await requireAdmin(["owner", "admin", "staff"]);

  const supplierId = z.string().uuid().parse(payload.supplierId);
  const locationId = z.string().uuid().parse(payload.locationId);
  const expectedDate = payload.expectedDate ? z.string().parse(payload.expectedDate) : undefined;
  const notes = payload.notes ? z.string().max(500).parse(payload.notes) : undefined;
  const lines = z
    .array(
      z.object({
        variantId: z.string().uuid(),
        qtyOrdered: z.number().int().positive("La quantité doit être supérieure à 0"),
        unitCostHtMillimes: z.number().int().nonnegative("Le coût unitaire HT ne peut pas être négatif"),
        taxRatePercent: z.number().min(0).max(100).optional(),
      })
    )
    .min(1, "Ajoutez au moins un produit")
    .parse(payload.lines);

  const po = await createPurchaseOrder(tenant.id, {
    supplierId,
    locationId,
    expectedDate,
    notes,
    createdBy: userId,
    lines: lines.map((l) => ({
      variantId: l.variantId,
      qtyOrdered: l.qtyOrdered,
      unitCostHtMillimes: l.unitCostHtMillimes,
      taxRatePercent: l.taxRatePercent,
    })),
  });

  await logAudit({
    tenantId: tenant.id,
    actorId: userId,
    action: "purchase_order.create",
    entity: "purchase_order",
    entityId: po.id,
    diff: { orderNumber: po.orderNumber, totalTtcMillimes: po.totalTtcMillimes },
  });

  revalidatePath("/admin/purchasing");
  revalidatePath("/admin/purchasing/orders");
  return { ok: true, purchaseOrder: po };
}

export async function updatePurchaseOrderStatusAction(formData: FormData) {
  const { tenant, userId } = await requireAdmin(["owner", "admin", "staff"]);
  const orderId = z.string().uuid().parse(formData.get("orderId"));
  const newStatus = z.enum(["draft", "sent", "cancelled"]).parse(formData.get("status")) as PurchaseOrderStatus;

  await updatePurchaseOrderStatus(tenant.id, orderId, newStatus);

  await logAudit({
    tenantId: tenant.id,
    actorId: userId,
    action: "purchase_order.status_update",
    entity: "purchase_order",
    entityId: orderId,
    diff: { status: newStatus },
  });

  revalidatePath("/admin/purchasing/orders");
  return { ok: true };
}

export async function receiveGoodsAction(payload: {
  purchaseOrderId: string;
  lines: Array<{
    poLineId: string;
    qtyReceived: number;
    unitCostHtMillimes?: number;
  }>;
  idempotencyKey?: string;
}) {
  const { tenant, userId } = await requireAdmin(["owner", "admin", "staff"]);
  const purchaseOrderId = z.string().uuid().parse(payload.purchaseOrderId);
  const idempotencyKey = payload.idempotencyKey ? z.string().parse(payload.idempotencyKey) : undefined;
  const lines = z
    .array(
      z.object({
        poLineId: z.string().uuid(),
        qtyReceived: z.number().int().positive("La quantité reçue doit être positive"),
        unitCostHtMillimes: z.number().int().nonnegative().optional(),
      })
    )
    .min(1, "Renseignez au moins une ligne reçue")
    .parse(payload.lines);

  const result = await receiveGoods(tenant.id, {
    purchaseOrderId,
    lines: lines.map((l) => ({
      poLineId: l.poLineId!,
      qtyReceived: l.qtyReceived!,
      unitCostHtMillimes: l.unitCostHtMillimes,
    })),
    idempotencyKey,
    actorId: userId,
  });

  await logAudit({
    tenantId: tenant.id,
    actorId: userId,
    action: "goods_receipt.create",
    entity: "goods_receipt",
    entityId: result.receiptId,
    diff: { receiptNumber: result.receiptNumber, status: result.status },
  });

  revalidatePath("/admin/purchasing");
  revalidatePath("/admin/purchasing/orders");
  revalidatePath(`/admin/purchasing/orders/${purchaseOrderId}/receive`);
  revalidatePath("/admin/inventory");
  revalidatePath("/admin/inventory/movements");

  return { ok: true, result };
}

export async function createSupplierInvoiceAction(payload: {
  supplierId: string;
  purchaseOrderId?: string;
  invoiceNumber: string;
  issueDate?: string;
  dueDate: string;
  attachmentUrl?: string;
  notes?: string;
  lines: Array<{
    poLineId?: string;
    variantId?: string;
    description: string;
    qty: number;
    unitCostHtMillimes: number;
    taxRatePercent?: number;
  }>;
}) {
  const { tenant, userId } = await requireAdmin(["owner", "admin", "staff"]);
  const supplierId = z.string().uuid().parse(payload.supplierId);
  const purchaseOrderId = payload.purchaseOrderId ? z.string().uuid().parse(payload.purchaseOrderId) : undefined;
  const invoiceNumber = z.string().trim().min(1, "Le numéro de facture est obligatoire").parse(payload.invoiceNumber);
  const dueDate = z.string().parse(payload.dueDate);
  const issueDate = payload.issueDate ? z.string().parse(payload.issueDate) : undefined;
  const attachmentUrl = payload.attachmentUrl ? z.string().parse(payload.attachmentUrl) : undefined;
  const notes = payload.notes ? z.string().max(500).parse(payload.notes) : undefined;
  const lines = z
    .array(
      z.object({
        poLineId: z.string().uuid().optional(),
        variantId: z.string().uuid().optional(),
        description: z.string().min(1),
        qty: z.number().int().positive(),
        unitCostHtMillimes: z.number().int().nonnegative(),
        taxRatePercent: z.number().min(0).max(100).optional(),
      })
    )
    .min(1, "Ajoutez au moins une ligne de facture")
    .parse(payload.lines);

  const invoice = await createSupplierInvoice(tenant.id, {
    supplierId,
    purchaseOrderId,
    invoiceNumber,
    issueDate,
    dueDate,
    attachmentUrl,
    notes,
    lines: lines.map((l) => ({
      poLineId: l.poLineId,
      variantId: l.variantId,
      description: l.description!,
      qty: l.qty!,
      unitCostHtMillimes: l.unitCostHtMillimes!,
      taxRatePercent: l.taxRatePercent,
    })),
  });

  await logAudit({
    tenantId: tenant.id,
    actorId: userId,
    action: "supplier_invoice.create",
    entity: "supplier_invoice",
    entityId: invoice.id,
    diff: { invoiceNumber, totalTtcMillimes: invoice.totalTtcMillimes },
  });

  revalidatePath("/admin/purchasing/invoices");
  revalidatePath("/admin/purchasing/payables");
  return { ok: true, invoice };
}

export async function recordSupplierPaymentAction(formData: FormData) {
  const { tenant, userId } = await requireAdmin(["owner", "admin", "staff"]);
  const supplierId = z.string().uuid().parse(formData.get("supplierId"));
  const invoiceId = z.string().uuid().optional().parse(formData.get("invoiceId") || undefined);
  const amountMillimes = z.coerce.number().int().positive("Le montant doit être positif").parse(formData.get("amountMillimes"));
  const method = z.enum(["cash", "bank_transfer", "check", "other"]).parse(formData.get("method")) as PaymentMethod;
  const paymentDate = z.string().optional().parse(formData.get("paymentDate") || undefined);
  const reference = z.string().trim().max(100).optional().parse(formData.get("reference") || undefined);
  const notes = z.string().trim().max(500).optional().parse(formData.get("notes") || undefined);

  const payment = await recordSupplierPayment(tenant.id, {
    supplierId,
    invoiceId,
    amountMillimes,
    method,
    paymentDate,
    reference,
    notes,
    createdBy: userId,
  });

  await logAudit({
    tenantId: tenant.id,
    actorId: userId,
    action: "supplier_payment.record",
    entity: "supplier_payment",
    entityId: payment.id,
    diff: { paymentNumber: payment.paymentNumber, amountMillimes },
  });

  revalidatePath("/admin/purchasing/invoices");
  revalidatePath("/admin/purchasing/payables");
  revalidatePath("/admin/purchasing/suppliers");
  return { ok: true, payment };
}

export async function returnGoodsToSupplierAction(payload: {
  supplierId: string;
  locationId: string;
  lines: Array<{
    variantId: string;
    qty: number;
    unitCostHtMillimes: number;
  }>;
  reason: string;
  invoiceId?: string;
}) {
  const { tenant, userId } = await requireAdmin(["owner", "admin", "staff"]);
  const supplierId = z.string().uuid().parse(payload.supplierId);
  const locationId = z.string().uuid().parse(payload.locationId);
  const reason = z.string().trim().min(3, "La raison du retour est obligatoire").max(500).parse(payload.reason);
  const invoiceId = payload.invoiceId ? z.string().uuid().parse(payload.invoiceId) : undefined;
  const lines = z
    .array(
      z.object({
        variantId: z.string().uuid(),
        qty: z.number().int().positive(),
        unitCostHtMillimes: z.number().int().nonnegative(),
      })
    )
    .min(1, "Ajoutez au moins un article à retourner")
    .parse(payload.lines);

  const result = await returnGoodsToSupplier(tenant.id, {
    supplierId,
    locationId,
    lines: lines.map((l) => ({
      variantId: l.variantId,
      qty: l.qty,
      unitCostHtMillimes: l.unitCostHtMillimes,
    })),
    reason,
    invoiceId,
    actorId: userId,
  });

  await logAudit({
    tenantId: tenant.id,
    actorId: userId,
    action: "supplier_return.create",
    entity: "supplier_credit_note",
    entityId: result.creditNoteId,
    diff: { creditNoteNumber: result.creditNoteNumber, totalAmountMillimes: result.totalAmountMillimes },
  });

  revalidatePath("/admin/purchasing/suppliers");
  revalidatePath("/admin/purchasing/payables");
  revalidatePath("/admin/inventory");
  revalidatePath("/admin/inventory/movements");

  return { ok: true, result };
}

/** Formats a Bon de Commande for instant WhatsApp sharing with Tunisian suppliers */
export async function getWhatsAppShareText(orderId: string): Promise<string> {
  const { tenant } = await requireAdmin(["owner", "admin", "staff"]);
  const po = await getPurchaseOrder(tenant.id, orderId);
  if (!po) throw new Error("Bon de commande introuvable.");

  const linesText = (po.lines ?? [])
    .map(
      (l, idx) =>
        `${idx + 1}. *${l.productName}*${l.variantSku ? ` (${l.variantSku})` : ""}\n   Qté: ${l.qtyOrdered} | PU HT: ${(l.unitCostHtMillimes / 1000).toFixed(3)} TND | Total TTC: ${(l.totalTtcMillimes / 1000).toFixed(3)} TND`
    )
    .join("\n");

  const totalDinar = (po.totalTtcMillimes / 1000).toFixed(3);

  const msg =
    `*BON DE COMMANDE : ${po.orderNumber}*\n` +
    `Boutique : *${tenant.name}*\n` +
    `Date : ${new Date(po.createdAt).toLocaleDateString("fr-TN")}\n` +
    (po.expectedDate ? `Date souhaitée : ${po.expectedDate}\n` : "") +
    `--------------------------------\n` +
    `*Articles commandés :*\n${linesText}\n` +
    `--------------------------------\n` +
    `*TOTAL TTC : ${totalDinar} TND*\n` +
    (po.notes ? `Note : ${po.notes}\n` : "") +
    `\nMerci de nous confirmer la réception et le délai de livraison.`;

  return encodeURIComponent(msg);
}

/** Uploads invoice/receipt document to the private bucket and returns its internal storage path */
export async function uploadSupplierDocumentAction(formData: FormData) {
  const { tenant } = await requireAdmin(["owner", "admin", "staff"]);
  const file = formData.get("file") as File | null;
  if (!file || file.size === 0) throw new Error("Fichier introuvable");

  const admin = createAdminClient();
  const fileExt = file.name.split(".").pop() || "pdf";
  const filePath = `${tenant.id}/${Date.now()}-${Math.random().toString(36).slice(2)}.${fileExt}`;

  const arrayBuffer = await file.arrayBuffer();
  const buffer = Buffer.from(arrayBuffer);

  const { error } = await admin.storage
    .from("supplier-documents")
    .upload(filePath, buffer, {
      contentType: file.type || "application/octet-stream",
      upsert: false,
    });

  if (error) throw new Error(`Erreur lors du téléchargement: ${error.message}`);

  return { ok: true, filePath };
}
