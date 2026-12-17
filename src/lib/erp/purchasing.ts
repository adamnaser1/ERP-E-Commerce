import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";

export type PurchaseOrderStatus =
  | "draft"
  | "sent"
  | "partially_received"
  | "received"
  | "cancelled";

export type SupplierInvoiceStatus =
  | "draft"
  | "pending"
  | "partially_paid"
  | "paid"
  | "cancelled";

export type PaymentMethod = "cash" | "bank_transfer" | "check" | "other";

export interface Supplier {
  id: string;
  tenantId: string;
  name: string;
  taxId: string | null;
  contactName: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  paymentTermsDays: number;
  notes: string | null;
  balanceMillimes?: number;
  createdAt: string;
  updatedAt: string;
}

export interface VariantSupplier {
  id: string;
  tenantId: string;
  variantId: string;
  supplierId: string;
  supplierName?: string;
  supplierSku: string | null;
  lastCostMillimes: number;
  leadTimeDays: number;
  isPreferred: boolean;
  createdAt: string;
}

export interface PurchaseOrderLine {
  id: string;
  purchaseOrderId: string;
  variantId: string;
  variantSku?: string | null;
  productName?: string;
  qtyOrdered: number;
  qtyReceived: number;
  unitCostHtMillimes: number;
  taxRatePercent: number;
  totalHtMillimes: number;
  totalTtcMillimes: number;
}

export interface PurchaseOrder {
  id: string;
  tenantId: string;
  orderNumber: string;
  supplierId: string;
  supplierName?: string;
  locationId: string;
  locationName?: string;
  status: PurchaseOrderStatus;
  expectedDate: string | null;
  totalHtMillimes: number;
  totalTaxMillimes: number;
  totalTtcMillimes: number;
  notes: string | null;
  createdBy: string | null;
  createdAt: string;
  updatedAt: string;
  lines?: PurchaseOrderLine[];
}

export interface GoodsReceiptLine {
  id: string;
  receiptId: string;
  poLineId: string;
  variantId: string;
  qtyReceived: number;
  unitCostHtMillimes: number;
}

export interface GoodsReceipt {
  id: string;
  tenantId: string;
  receiptNumber: string;
  purchaseOrderId: string;
  supplierId: string;
  locationId: string;
  receivedAt: string;
  idempotencyKey: string | null;
  notes: string | null;
  createdBy: string | null;
  lines?: GoodsReceiptLine[];
}

export interface SupplierInvoiceLine {
  id: string;
  invoiceId: string;
  poLineId: string | null;
  variantId: string | null;
  description: string;
  qty: number;
  unitCostHtMillimes: number;
  taxRatePercent: number;
  totalHtMillimes: number;
  totalTaxMillimes: number;
  totalTtcMillimes: number;
}

export interface SupplierInvoice {
  id: string;
  tenantId: string;
  supplierId: string;
  supplierName?: string;
  purchaseOrderId: string | null;
  invoiceNumber: string;
  issueDate: string;
  dueDate: string;
  status: SupplierInvoiceStatus;
  totalHtMillimes: number;
  totalTaxMillimes: number;
  totalTtcMillimes: number;
  attachmentUrl: string | null;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
  lines?: SupplierInvoiceLine[];
}

export interface SupplierPayment {
  id: string;
  tenantId: string;
  paymentNumber: string;
  supplierId: string;
  supplierName?: string;
  invoiceId: string | null;
  invoiceNumber?: string | null;
  amountMillimes: number;
  method: PaymentMethod;
  paymentDate: string;
  reference: string | null;
  notes: string | null;
  createdBy: string | null;
  createdAt: string;
}

export interface SupplierCreditNote {
  id: string;
  tenantId: string;
  creditNoteNumber: string;
  supplierId: string;
  supplierName?: string;
  invoiceId: string | null;
  amountMillimes: number;
  reason: string;
  createdBy: string | null;
  createdAt: string;
}

export interface PayablesAging {
  supplierId: string;
  supplierName: string;
  totalDueMillimes: number;
  current0to30Millimes: number;
  aging31to60Millimes: number;
  aging60PlusMillimes: number;
  invoicesCount: number;
}

export interface ReorderSuggestion {
  variantId: string;
  variantSku: string | null;
  productName: string;
  currentStock: number;
  reorderLevel: number;
  suggestedQty: number;
  preferredSupplierId: string | null;
  preferredSupplierName: string | null;
  lastCostMillimes: number;
}

export interface ThreeWayMatchResult {
  purchaseOrderId: string;
  orderNumber: string;
  supplierName: string;
  status: "matched" | "quantity_mismatch" | "price_mismatch" | "unreceived" | "uninvoiced";
  totalOrderedTtcMillimes: number;
  totalReceivedQty: number;
  totalOrderedQty: number;
  totalInvoicedTtcMillimes: number;
  lines: Array<{
    variantId: string;
    productName: string;
    qtyOrdered: number;
    qtyReceived: number;
    qtyInvoiced: number;
    orderedCostHtMillimes: number;
    invoicedCostHtMillimes: number;
    isMatched: boolean;
  }>;
}

export interface VatReport {
  periodStart: string;
  periodEnd: string;
  vatCollectedMillimes: number; // TVA collectée sur les ventes
  vatDeductibleMillimes: number; // TVA déductible sur les achats
  netVatPayableMillimes: number; // TVA à payer (ou crédit de TVA)
  notes: string;
}

// ---------------------------------------------------------------------------
// Suppliers Directory
// ---------------------------------------------------------------------------

export async function listSuppliers(tenantId: string): Promise<Supplier[]> {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("suppliers")
    .select("*")
    .eq("tenant_id", tenantId)
    .order("name");

  if (error) throw new Error(`Failed to list suppliers: ${error.message}`);

  const suppliers: Supplier[] = [];
  for (const row of data ?? []) {
    // Reconcile balance
    const { data: balData } = await admin.rpc("reconcile_supplier_balance", {
      p_tenant_id: tenantId,
      p_supplier_id: row.id,
    });

    suppliers.push({
      id: row.id,
      tenantId: row.tenant_id,
      name: row.name,
      taxId: row.tax_id,
      contactName: row.contact_name,
      phone: row.phone,
      email: row.email,
      address: row.address,
      paymentTermsDays: row.payment_terms_days,
      notes: row.notes,
      balanceMillimes: Number(balData?.balance_millimes ?? 0),
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    });
  }

  return suppliers;
}

export async function createSupplier(
  tenantId: string,
  params: {
    name: string;
    taxId?: string;
    contactName?: string;
    phone?: string;
    email?: string;
    address?: string;
    paymentTermsDays?: number;
    notes?: string;
  }
): Promise<Supplier> {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("suppliers")
    .insert({
      tenant_id: tenantId,
      name: params.name.trim(),
      tax_id: params.taxId?.trim() || null,
      contact_name: params.contactName?.trim() || null,
      phone: params.phone?.trim() || null,
      email: params.email?.trim() || null,
      address: params.address?.trim() || null,
      payment_terms_days: params.paymentTermsDays ?? 30,
      notes: params.notes?.trim() || null,
    })
    .select()
    .single();

  if (error) throw new Error(`Failed to create supplier: ${error.message}`);

  return {
    id: data.id,
    tenantId: data.tenant_id,
    name: data.name,
    taxId: data.tax_id,
    contactName: data.contact_name,
    phone: data.phone,
    email: data.email,
    address: data.address,
    paymentTermsDays: data.payment_terms_days,
    notes: data.notes,
    balanceMillimes: 0,
    createdAt: data.created_at,
    updatedAt: data.updated_at,
  };
}

export async function updateSupplier(
  tenantId: string,
  supplierId: string,
  params: Partial<Omit<Supplier, "id" | "tenantId" | "createdAt" | "updatedAt" | "balanceMillimes">>
): Promise<void> {
  const admin = createAdminClient();
  const updateData: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (params.name !== undefined) updateData.name = params.name.trim();
  if (params.taxId !== undefined) updateData.tax_id = params.taxId?.trim() || null;
  if (params.contactName !== undefined) updateData.contact_name = params.contactName?.trim() || null;
  if (params.phone !== undefined) updateData.phone = params.phone?.trim() || null;
  if (params.email !== undefined) updateData.email = params.email?.trim() || null;
  if (params.address !== undefined) updateData.address = params.address?.trim() || null;
  if (params.paymentTermsDays !== undefined) updateData.payment_terms_days = params.paymentTermsDays;
  if (params.notes !== undefined) updateData.notes = params.notes?.trim() || null;

  const { error } = await admin
    .from("suppliers")
    .update(updateData)
    .eq("id", supplierId)
    .eq("tenant_id", tenantId);

  if (error) throw new Error(`Failed to update supplier: ${error.message}`);
}

// ---------------------------------------------------------------------------
// Purchase Orders & Builder
// ---------------------------------------------------------------------------

export async function listPurchaseOrders(
  tenantId: string,
  filter?: { status?: PurchaseOrderStatus; supplierId?: string }
): Promise<PurchaseOrder[]> {
  const admin = createAdminClient();
  let query = admin
    .from("purchase_orders")
    .select(`
      *,
      supplier:suppliers(name),
      location:locations(name)
    `)
    .eq("tenant_id", tenantId)
    .order("created_at", { ascending: false });

  if (filter?.status) query = query.eq("status", filter.status);
  if (filter?.supplierId) query = query.eq("supplier_id", filter.supplierId);

  const { data, error } = await query;
  if (error) throw new Error(`Failed to list purchase orders: ${error.message}`);

  return (data ?? []).map((row) => ({
    id: row.id,
    tenantId: row.tenant_id,
    orderNumber: row.order_number,
    supplierId: row.supplier_id,
    supplierName: (row.supplier as unknown as { name: string } | null)?.name ?? "Inconnu",
    locationId: row.location_id,
    locationName: (row.location as unknown as { name: string } | null)?.name ?? "Dépôt",
    status: row.status as PurchaseOrderStatus,
    expectedDate: row.expected_date,
    totalHtMillimes: Number(row.total_ht_millimes),
    totalTaxMillimes: Number(row.total_tax_millimes),
    totalTtcMillimes: Number(row.total_ttc_millimes),
    notes: row.notes,
    createdBy: row.created_by,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }));
}

function extractProductName(p: unknown): string {
  if (!p) return "Produit";
  if (typeof p === "string") return p;
  if (typeof p === "object" && p !== null) {
    const obj = p as Record<string, string>;
    return obj.fr || obj.ar || obj.en || Object.values(obj)[0] || "Produit";
  }
  return "Produit";
}

export async function getPurchaseOrder(
  tenantId: string,
  orderId: string
): Promise<PurchaseOrder | null> {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("purchase_orders")
    .select(`
      *,
      supplier:suppliers(name, phone, email, tax_id),
      location:locations(name),
      lines:purchase_order_lines(
        *,
        variant:product_variants(
          sku,
          barcode,
          product:products(name)
        )
      )
    `)
    .eq("id", orderId)
    .eq("tenant_id", tenantId)
    .single();

  if (error || !data) return null;

  type VariantJoin = { sku: string | null; product: { name: unknown } | null };
  const lines: PurchaseOrderLine[] = (data.lines ?? []).map((l: Record<string, unknown>) => {
    const v = l.variant as unknown as VariantJoin | null;
    return {
      id: l.id as string,
      purchaseOrderId: l.purchase_order_id as string,
      variantId: l.variant_id as string,
      variantSku: v?.sku ?? null,
      productName: extractProductName(v?.product?.name),
      qtyOrdered: Number(l.qty_ordered),
      qtyReceived: Number(l.qty_received),
      unitCostHtMillimes: Number(l.unit_cost_ht_millimes),
      taxRatePercent: Number(l.tax_rate_percent),
      totalHtMillimes: Number(l.total_ht_millimes),
      totalTtcMillimes: Number(l.total_ttc_millimes),
    };
  });

  return {
    id: data.id,
    tenantId: data.tenant_id,
    orderNumber: data.order_number,
    supplierId: data.supplier_id,
    supplierName: (data.supplier as unknown as { name: string } | null)?.name ?? "Inconnu",
    locationId: data.location_id,
    locationName: (data.location as unknown as { name: string } | null)?.name ?? "Dépôt",
    status: data.status as PurchaseOrderStatus,
    expectedDate: data.expected_date,
    totalHtMillimes: Number(data.total_ht_millimes),
    totalTaxMillimes: Number(data.total_tax_millimes),
    totalTtcMillimes: Number(data.total_ttc_millimes),
    notes: data.notes,
    createdBy: data.created_by,
    createdAt: data.created_at,
    updatedAt: data.updated_at,
    lines,
  };
}

export async function createPurchaseOrder(
  tenantId: string,
  params: {
    supplierId: string;
    locationId: string;
    expectedDate?: string;
    notes?: string;
    createdBy?: string;
    lines: Array<{
      variantId: string;
      qtyOrdered: number;
      unitCostHtMillimes: number;
      taxRatePercent?: number;
    }>;
  }
): Promise<PurchaseOrder> {
  if (!params.lines.length) throw new Error("Un bon de commande doit contenir au moins une ligne.");

  const admin = createAdminClient();

  // Generate sequence number BC-YYMM-XXXX
  const { count } = await admin
    .from("purchase_orders")
    .select("*", { count: "exact", head: true })
    .eq("tenant_id", tenantId);

  const now = new Date();
  const yymm = `${String(now.getFullYear()).slice(2)}${String(now.getMonth() + 1).padStart(2, "0")}`;
  const seq = String((count ?? 0) + 1).padStart(4, "0");
  const orderNumber = `BC-${yymm}-${seq}`;

  let totalHt = 0;
  let totalTax = 0;
  let totalTtc = 0;

  const lineInserts = params.lines.map((line) => {
    const taxRate = line.taxRatePercent ?? 19.0;
    const lineHt = line.qtyOrdered * line.unitCostHtMillimes;
    const lineTax = Math.round((lineHt * taxRate) / 100);
    const lineTtc = lineHt + lineTax;

    totalHt += lineHt;
    totalTax += lineTax;
    totalTtc += lineTtc;

    return {
      tenant_id: tenantId,
      variant_id: line.variantId,
      qty_ordered: line.qtyOrdered,
      qty_received: 0,
      unit_cost_ht_millimes: line.unitCostHtMillimes,
      tax_rate_percent: taxRate,
      total_ht_millimes: lineHt,
      total_ttc_millimes: lineTtc,
    };
  });

  // Create header
  const { data: po, error: poErr } = await admin
    .from("purchase_orders")
    .insert({
      tenant_id: tenantId,
      order_number: orderNumber,
      supplier_id: params.supplierId,
      location_id: params.locationId,
      status: "draft",
      expected_date: params.expectedDate || null,
      total_ht_millimes: totalHt,
      total_tax_millimes: totalTax,
      total_ttc_millimes: totalTtc,
      notes: params.notes || null,
      created_by: params.createdBy || null,
    })
    .select()
    .single();

  if (poErr || !po) throw new Error(`Failed to create purchase order: ${poErr?.message}`);

  // Create lines
  const linesWithPoId = lineInserts.map((l) => ({ ...l, purchase_order_id: po.id }));
  const { error: lineErr } = await admin.from("purchase_order_lines").insert(linesWithPoId);
  if (lineErr) throw new Error(`Failed to create PO lines: ${lineErr.message}`);

  return {
    id: po.id,
    tenantId: po.tenant_id,
    orderNumber: po.order_number,
    supplierId: po.supplier_id,
    locationId: po.location_id,
    status: po.status,
    expectedDate: po.expected_date,
    totalHtMillimes: totalHt,
    totalTaxMillimes: totalTax,
    totalTtcMillimes: totalTtc,
    notes: po.notes,
    createdBy: po.created_by,
    createdAt: po.created_at,
    updatedAt: po.updated_at,
  };
}

export async function updatePurchaseOrderStatus(
  tenantId: string,
  orderId: string,
  newStatus: PurchaseOrderStatus
): Promise<void> {
  const admin = createAdminClient();
  const { error } = await admin
    .from("purchase_orders")
    .update({ status: newStatus, updated_at: new Date().toISOString() })
    .eq("id", orderId)
    .eq("tenant_id", tenantId);

  if (error) throw new Error(`Failed to update status: ${error.message}`);
}

// ---------------------------------------------------------------------------
// Goods Receipts & Receive Goods RPC
// ---------------------------------------------------------------------------

export async function receiveGoods(
  tenantId: string,
  params: {
    purchaseOrderId: string;
    lines: Array<{
      poLineId: string;
      qtyReceived: number;
      unitCostHtMillimes?: number;
    }>;
    idempotencyKey?: string;
    actorId?: string;
  }
): Promise<{ receiptId: string; receiptNumber?: string; status: string; alreadyProcessed: boolean }> {
  const admin = createAdminClient();

  const linesPayload = params.lines.map((l) => ({
    po_line_id: l.poLineId,
    qty_received: l.qtyReceived,
    unit_cost_ht_millimes: l.unitCostHtMillimes ?? 0,
  }));

  const { data, error } = await admin.rpc("receive_goods", {
    p_tenant_id: tenantId,
    p_po_id: params.purchaseOrderId,
    p_lines: linesPayload,
    p_idempotency_key: params.idempotencyKey || null,
    p_actor_id: params.actorId || null,
  });

  if (error) throw new Error(`Failed to receive goods: ${error.message}`);

  return {
    receiptId: data.receipt_id,
    receiptNumber: data.receipt_number,
    status: data.status,
    alreadyProcessed: Boolean(data.already_processed),
  };
}

export async function listGoodsReceipts(tenantId: string, purchaseOrderId?: string): Promise<GoodsReceipt[]> {
  const admin = createAdminClient();
  let query = admin
    .from("goods_receipts")
    .select(`
      *,
      lines:goods_receipt_lines(*)
    `)
    .eq("tenant_id", tenantId)
    .order("received_at", { ascending: false });

  if (purchaseOrderId) query = query.eq("purchase_order_id", purchaseOrderId);

  const { data, error } = await query;
  if (error) throw new Error(`Failed to list goods receipts: ${error.message}`);

  return (data ?? []).map((row) => ({
    id: row.id,
    tenantId: row.tenant_id,
    receiptNumber: row.receipt_number,
    purchaseOrderId: row.purchase_order_id,
    supplierId: row.supplier_id,
    locationId: row.location_id,
    receivedAt: row.received_at,
    idempotencyKey: row.idempotency_key,
    notes: row.notes,
    createdBy: row.created_by,
    lines: (row.lines ?? []).map((l: Record<string, unknown>) => ({
      id: l.id as string,
      receiptId: l.receipt_id as string,
      poLineId: l.po_line_id as string,
      variantId: l.variant_id as string,
      qtyReceived: Number(l.qty_received),
      unitCostHtMillimes: Number(l.unit_cost_ht_millimes),
    })),
  }));
}

// ---------------------------------------------------------------------------
// Supplier Invoices & Private Attachments
// ---------------------------------------------------------------------------

export async function listSupplierInvoices(
  tenantId: string,
  filter?: { supplierId?: string; status?: SupplierInvoiceStatus }
): Promise<SupplierInvoice[]> {
  const admin = createAdminClient();
  let query = admin
    .from("supplier_invoices")
    .select(`
      *,
      supplier:suppliers(name)
    `)
    .eq("tenant_id", tenantId)
    .order("issue_date", { ascending: false });

  if (filter?.supplierId) query = query.eq("supplier_id", filter.supplierId);
  if (filter?.status) query = query.eq("status", filter.status);

  const { data, error } = await query;
  if (error) throw new Error(`Failed to list supplier invoices: ${error.message}`);

  return (data ?? []).map((row) => ({
    id: row.id,
    tenantId: row.tenant_id,
    supplierId: row.supplier_id,
    supplierName: (row.supplier as unknown as { name: string } | null)?.name ?? "Fournisseur",
    purchaseOrderId: row.purchase_order_id,
    invoiceNumber: row.invoice_number,
    issueDate: row.issue_date,
    dueDate: row.due_date,
    status: row.status as SupplierInvoiceStatus,
    totalHtMillimes: Number(row.total_ht_millimes),
    totalTaxMillimes: Number(row.total_tax_millimes),
    totalTtcMillimes: Number(row.total_ttc_millimes),
    attachmentUrl: row.attachment_url,
    notes: row.notes,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }));
}

export async function createSupplierInvoice(
  tenantId: string,
  params: {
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
  }
): Promise<SupplierInvoice> {
  const admin = createAdminClient();

  let totalHt = 0;
  let totalTax = 0;
  let totalTtc = 0;

  const lines = params.lines.map((l) => {
    const taxRate = l.taxRatePercent ?? 19.0;
    const lineHt = l.qty * l.unitCostHtMillimes;
    const lineTax = Math.round((lineHt * taxRate) / 100);
    const lineTtc = lineHt + lineTax;

    totalHt += lineHt;
    totalTax += lineTax;
    totalTtc += lineTtc;

    return {
      po_line_id: l.poLineId || null,
      variant_id: l.variantId || null,
      description: l.description,
      qty: l.qty,
      unit_cost_ht_millimes: l.unitCostHtMillimes,
      tax_rate_percent: taxRate,
      total_ht_millimes: lineHt,
      total_tax_millimes: lineTax,
      total_ttc_millimes: lineTtc,
    };
  });

  const { data: inv, error: invErr } = await admin
    .from("supplier_invoices")
    .insert({
      tenant_id: tenantId,
      supplier_id: params.supplierId,
      purchase_order_id: params.purchaseOrderId || null,
      invoice_number: params.invoiceNumber.trim(),
      issue_date: params.issueDate || new Date().toISOString().split("T")[0],
      due_date: params.dueDate,
      status: "pending",
      total_ht_millimes: totalHt,
      total_tax_millimes: totalTax,
      total_ttc_millimes: totalTtc,
      attachment_url: params.attachmentUrl || null,
      notes: params.notes || null,
    })
    .select()
    .single();

  if (invErr || !inv) throw new Error(`Failed to create supplier invoice: ${invErr?.message}`);

  const linesWithInvId = lines.map((l) => ({ ...l, invoice_id: inv.id }));
  const { error: lineErr } = await admin.from("supplier_invoice_lines").insert(linesWithInvId);
  if (lineErr) throw new Error(`Failed to create invoice lines: ${lineErr.message}`);

  return {
    id: inv.id,
    tenantId: inv.tenant_id,
    supplierId: inv.supplier_id,
    purchaseOrderId: inv.purchase_order_id,
    invoiceNumber: inv.invoice_number,
    issueDate: inv.issue_date,
    dueDate: inv.due_date,
    status: inv.status,
    totalHtMillimes: totalHt,
    totalTaxMillimes: totalTax,
    totalTtcMillimes: totalTtc,
    attachmentUrl: inv.attachment_url,
    notes: inv.notes,
    createdAt: inv.created_at,
    updatedAt: inv.updated_at,
  };
}

export async function getSupplierDocumentSignedUrl(filePath: string): Promise<string> {
  const admin = createAdminClient();
  const { data, error } = await admin.storage
    .from("supplier-documents")
    .createSignedUrl(filePath, 3600); // 1 hour expiry

  if (error || !data) throw new Error(`Failed to sign document URL: ${error?.message}`);
  return data.signedUrl;
}

// ---------------------------------------------------------------------------
// Supplier Payments & Payables Aging
// ---------------------------------------------------------------------------

export async function recordSupplierPayment(
  tenantId: string,
  params: {
    supplierId: string;
    invoiceId?: string;
    amountMillimes: number;
    method: PaymentMethod;
    paymentDate?: string;
    reference?: string;
    notes?: string;
    createdBy?: string;
  }
): Promise<SupplierPayment> {
  const admin = createAdminClient();

  // Generate sequence number PAY-YYMM-XXXX
  const { count } = await admin
    .from("supplier_payments")
    .select("*", { count: "exact", head: true })
    .eq("tenant_id", tenantId);

  const now = new Date();
  const yymm = `${String(now.getFullYear()).slice(2)}${String(now.getMonth() + 1).padStart(2, "0")}`;
  const seq = String((count ?? 0) + 1).padStart(4, "0");
  const paymentNumber = `REG-${yymm}-${seq}`;

  const { data: pay, error: payErr } = await admin
    .from("supplier_payments")
    .insert({
      tenant_id: tenantId,
      payment_number: paymentNumber,
      supplier_id: params.supplierId,
      invoice_id: params.invoiceId || null,
      amount_millimes: params.amountMillimes,
      method: params.method,
      payment_date: params.paymentDate || new Date().toISOString().split("T")[0],
      reference: params.reference || null,
      notes: params.notes || null,
      created_by: params.createdBy || null,
    })
    .select()
    .single();

  if (payErr || !pay) throw new Error(`Failed to record payment: ${payErr?.message}`);

  // If tied to an invoice, check if invoice is fully paid
  if (params.invoiceId) {
    const { data: payments } = await admin
      .from("supplier_payments")
      .select("amount_millimes")
      .eq("invoice_id", params.invoiceId);

    const totalPaid = (payments ?? []).reduce((acc, p) => acc + Number(p.amount_millimes), 0);

    const { data: inv } = await admin
      .from("supplier_invoices")
      .select("total_ttc_millimes")
      .eq("id", params.invoiceId)
      .single();

    if (inv) {
      const invTotal = Number(inv.total_ttc_millimes);
      const nextStatus: SupplierInvoiceStatus =
        totalPaid >= invTotal ? "paid" : totalPaid > 0 ? "partially_paid" : "pending";

      await admin
        .from("supplier_invoices")
        .update({ status: nextStatus, updated_at: new Date().toISOString() })
        .eq("id", params.invoiceId);
    }
  }

  return {
    id: pay.id,
    tenantId: pay.tenant_id,
    paymentNumber: pay.payment_number,
    supplierId: pay.supplier_id,
    invoiceId: pay.invoice_id,
    amountMillimes: Number(pay.amount_millimes),
    method: pay.method as PaymentMethod,
    paymentDate: pay.payment_date,
    reference: pay.reference,
    notes: pay.notes,
    createdBy: pay.created_by,
    createdAt: pay.created_at,
  };
}

export async function getPayablesAging(tenantId: string): Promise<PayablesAging[]> {
  const admin = createAdminClient();

  // Get all pending or partially paid supplier invoices
  const { data: invoices, error } = await admin
    .from("supplier_invoices")
    .select(`
      id,
      supplier_id,
      total_ttc_millimes,
      due_date,
      supplier:suppliers(name)
    `)
    .eq("tenant_id", tenantId)
    .in("status", ["pending", "partially_paid"]);

  if (error) throw new Error(`Failed to load payables aging: ${error.message}`);

  // Fetch payments for these invoices
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const supplierMap = new Map<string, PayablesAging>();

  for (const inv of invoices ?? []) {
    const suppId = inv.supplier_id;
    const suppName = (inv.supplier as unknown as { name: string } | null)?.name ?? "Inconnu";

    const { data: payments } = await admin
      .from("supplier_payments")
      .select("amount_millimes")
      .eq("invoice_id", inv.id);

    const totalPaid = (payments ?? []).reduce((acc, p) => acc + Number(p.amount_millimes), 0);
    const balanceDue = Number(inv.total_ttc_millimes) - totalPaid;

    if (balanceDue <= 0) continue;

    const dueDate = new Date(inv.due_date);
    const diffDays = Math.floor((today.getTime() - dueDate.getTime()) / (1000 * 60 * 60 * 24));

    if (!supplierMap.has(suppId)) {
      supplierMap.set(suppId, {
        supplierId: suppId,
        supplierName: suppName,
        totalDueMillimes: 0,
        current0to30Millimes: 0,
        aging31to60Millimes: 0,
        aging60PlusMillimes: 0,
        invoicesCount: 0,
      });
    }

    const aging = supplierMap.get(suppId)!;
    aging.totalDueMillimes += balanceDue;
    aging.invoicesCount += 1;

    if (diffDays <= 30) {
      aging.current0to30Millimes += balanceDue;
    } else if (diffDays <= 60) {
      aging.aging31to60Millimes += balanceDue;
    } else {
      aging.aging60PlusMillimes += balanceDue;
    }
  }

  return Array.from(supplierMap.values()).sort(
    (a, b) => b.totalDueMillimes - a.totalDueMillimes
  );
}

// ---------------------------------------------------------------------------
// Supplier Returns & Credit Notes
// ---------------------------------------------------------------------------

export async function returnGoodsToSupplier(
  tenantId: string,
  params: {
    supplierId: string;
    locationId: string;
    lines: Array<{
      variantId: string;
      qty: number;
      unitCostHtMillimes: number;
    }>;
    reason: string;
    invoiceId?: string;
    actorId?: string;
  }
): Promise<{ creditNoteId: string; creditNoteNumber: string; totalAmountMillimes: number }> {
  const admin = createAdminClient();

  const linesPayload = params.lines.map((l) => ({
    variant_id: l.variantId,
    qty: l.qty,
    unit_cost_ht_millimes: l.unitCostHtMillimes,
  }));

  const { data, error } = await admin.rpc("return_goods_to_supplier", {
    p_tenant_id: tenantId,
    p_supplier_id: params.supplierId,
    p_location_id: params.locationId,
    p_lines: linesPayload,
    p_reason: params.reason,
    p_invoice_id: params.invoiceId || null,
    p_actor_id: params.actorId || null,
  });

  if (error) throw new Error(`Failed to return goods to supplier: ${error.message}`);

  return {
    creditNoteId: data.credit_note_id,
    creditNoteNumber: data.credit_note_number,
    totalAmountMillimes: Number(data.total_amount_millimes),
  };
}

// ---------------------------------------------------------------------------
// 3-Way Match Check (PO vs Goods Receipt vs Supplier Invoice)
// ---------------------------------------------------------------------------

export async function getThreeWayMatch(
  tenantId: string,
  purchaseOrderId: string
): Promise<ThreeWayMatchResult> {
  const admin = createAdminClient();

  const po = await getPurchaseOrder(tenantId, purchaseOrderId);
  if (!po) throw new Error("Purchase order not found");

  const receipts = await listGoodsReceipts(tenantId, purchaseOrderId);
  const receiptsLines = receipts.flatMap((r) => r.lines ?? []);

  const { data: invLines } = await admin
    .from("supplier_invoice_lines")
    .select(`
      *,
      invoice:supplier_invoices!inner(status)
    `)
    .in("po_line_id", po.lines?.map((l) => l.id) ?? [])
    .neq("invoice.status", "cancelled");

  let totalReceivedQty = 0;
  let totalOrderedQty = 0;
  let totalInvoicedTtc = 0;
  let hasPriceMismatch = false;
  let hasQtyMismatch = false;

  const linesMatch = (po.lines ?? []).map((poLine) => {
    totalOrderedQty += poLine.qtyOrdered;

    // Total received for this line across all receipts
    const lineReceipts = receiptsLines.filter((rl) => rl.poLineId === poLine.id);
    const qtyReceived = lineReceipts.reduce((sum, r) => sum + r.qtyReceived, 0);
    totalReceivedQty += qtyReceived;

    // Total invoiced for this line
    const lineInvoices = (invLines ?? []).filter((il: Record<string, unknown>) => il.po_line_id === poLine.id);
    const qtyInvoiced = lineInvoices.reduce((sum, i: Record<string, unknown>) => sum + Number(i.qty), 0);
    const invoicedCostHt = lineInvoices.length > 0 ? Number(lineInvoices[0].unit_cost_ht_millimes) : poLine.unitCostHtMillimes;
    const invoicedTtc = lineInvoices.reduce((sum, i: Record<string, unknown>) => sum + Number(i.total_ttc_millimes), 0);
    totalInvoicedTtc += invoicedTtc;

    const qtyMatches = qtyReceived === poLine.qtyOrdered && qtyInvoiced === poLine.qtyOrdered;
    const priceMatches = invoicedCostHt === poLine.unitCostHtMillimes;

    if (!qtyMatches && qtyInvoiced > 0) hasQtyMismatch = true;
    if (!priceMatches && lineInvoices.length > 0) hasPriceMismatch = true;

    return {
      variantId: poLine.variantId,
      productName: poLine.productName ?? "Produit",
      qtyOrdered: poLine.qtyOrdered,
      qtyReceived,
      qtyInvoiced,
      orderedCostHtMillimes: poLine.unitCostHtMillimes,
      invoicedCostHtMillimes: invoicedCostHt,
      isMatched: qtyMatches && priceMatches,
    };
  });

  let overallStatus: ThreeWayMatchResult["status"] = "matched";
  if (totalReceivedQty === 0) {
    overallStatus = "unreceived";
  } else if (totalInvoicedTtc === 0) {
    overallStatus = "uninvoiced";
  } else if (hasPriceMismatch) {
    overallStatus = "price_mismatch";
  } else if (hasQtyMismatch || totalReceivedQty < totalOrderedQty) {
    overallStatus = "quantity_mismatch";
  }

  return {
    purchaseOrderId: po.id,
    orderNumber: po.orderNumber,
    supplierName: po.supplierName ?? "Fournisseur",
    status: overallStatus,
    totalOrderedTtcMillimes: po.totalTtcMillimes,
    totalReceivedQty,
    totalOrderedQty,
    totalInvoicedTtcMillimes: totalInvoicedTtc,
    lines: linesMatch,
  };
}

// ---------------------------------------------------------------------------
// Reorder Suggestions (Low stock grouped by preferred supplier)
// ---------------------------------------------------------------------------

export async function getReorderSuggestions(tenantId: string): Promise<ReorderSuggestion[]> {
  const admin = createAdminClient();

  // Get variants with positive reorder level
  const { data: variants, error } = await admin
    .from("product_variants")
    .select(`
      id,
      sku,
      stock,
      reorder_level,
      reorder_qty,
      avg_cost_millimes,
      last_cost_millimes,
      product:products(name)
    `)
    .eq("tenant_id", tenantId)
    .gt("reorder_level", 0);

  if (error) throw new Error(`Failed to check reorder levels: ${error.message}`);

  const suggestions: ReorderSuggestion[] = [];

  for (const v of variants ?? []) {
    const curStock = Number(v.stock);
    const reorderLevel = Number(v.reorder_level);
    if (curStock <= reorderLevel) {
      // Find preferred supplier
      const { data: vs } = await admin
        .from("variant_suppliers")
        .select(`
          supplier_id,
          last_cost_millimes,
          supplier:suppliers(name)
        `)
        .eq("variant_id", v.id)
        .eq("is_preferred", true)
        .maybeSingle();

      const suggestedQty = Number(v.reorder_qty) > 0 ? Number(v.reorder_qty) : reorderLevel * 2 - curStock;
      const lastCost = vs ? Number(vs.last_cost_millimes) : Number(v.last_cost_millimes) || Number(v.avg_cost_millimes);

      suggestions.push({
        variantId: v.id,
        variantSku: v.sku,
        productName: extractProductName((v.product as unknown as { name: unknown } | null)?.name),
        currentStock: curStock,
        reorderLevel,
        suggestedQty: Math.max(1, suggestedQty),
        preferredSupplierId: vs?.supplier_id ?? null,
        preferredSupplierName: (vs?.supplier as unknown as { name: string } | null)?.name ?? null,
        lastCostMillimes: lastCost,
      });
    }
  }

  return suggestions;
}

// ---------------------------------------------------------------------------
// Indicative VAT Report (TVA Collectée vs TVA Déductible)
// ---------------------------------------------------------------------------

export async function getIndicativeVatReport(
  tenantId: string,
  periodStart: string,
  periodEnd: string
): Promise<VatReport> {
  const admin = createAdminClient();

  // 1. VAT collected on completed/delivered customer orders
  const { data: orders } = await admin
    .from("orders")
    .select("total_tax_millimes")
    .eq("tenant_id", tenantId)
    .in("status", ["confirmed", "shipped", "delivered"])
    .gte("created_at", `${periodStart}T00:00:00Z`)
    .lte("created_at", `${periodEnd}T23:59:59Z`);

  const vatCollected = (orders ?? []).reduce(
    (sum, o) => sum + Number(o.total_tax_millimes ?? 0),
    0
  );

  // 2. VAT deductible on supplier invoices
  const { data: invoices } = await admin
    .from("supplier_invoices")
    .select("total_tax_millimes")
    .eq("tenant_id", tenantId)
    .neq("status", "cancelled")
    .gte("issue_date", periodStart)
    .lte("issue_date", periodEnd);

  const vatDeductible = (invoices ?? []).reduce(
    (sum, i) => sum + Number(i.total_tax_millimes ?? 0),
    0
  );

  const netVat = vatCollected - vatDeductible;

  return {
    periodStart,
    periodEnd,
    vatCollectedMillimes: vatCollected,
    vatDeductibleMillimes: vatDeductible,
    netVatPayableMillimes: netVat,
    notes: "Rapport indicatif de TVA. TODO(verify): Faire valider par votre expert-comptable avant déclaration fiscale.",
  };
}

