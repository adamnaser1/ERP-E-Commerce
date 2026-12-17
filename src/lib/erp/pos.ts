import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
export * from "./pos-types";
import {
  type PaymentMethod,
  type Register,
  type CashSession,
  type PosProductItem,
  type PosSaleItemInput,
  type PosPaymentInput,
  type PosSaleResult,
  type ZReportData,
  type CustomerCreditSummary,
  type CustomerLedgerEntry,
} from "./pos-types";

function extractName(nameObj: unknown): string {
  if (!nameObj) return "Article";
  if (typeof nameObj === "string") return nameObj;
  if (typeof nameObj === "object" && nameObj !== null) {
    const o = nameObj as Record<string, string>;
    return o.fr || o.ar || o.en || Object.values(o)[0] || "Article";
  }
  return "Article";
}

// =====================================================================
// Registers
// =====================================================================

export async function listRegisters(tenantId: string): Promise<Register[]> {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("registers")
    .select("*, location:locations(name)")
    .eq("tenant_id", tenantId)
    .order("code");

  if (error) throw new Error(`Failed to list registers: ${error.message}`);

  return (data ?? []).map((r: Record<string, unknown>) => {
    const loc = r.location as { name: string } | null;
    return {
      id: r.id as string,
      tenantId: r.tenant_id as string,
      locationId: r.location_id as string,
      name: r.name as string,
      code: r.code as string,
      isActive: Boolean(r.is_active),
      createdAt: r.created_at as string,
      locationName: loc?.name ?? "Dépôt Principal",
    };
  });
}

export async function getOrCreateDefaultRegister(tenantId: string): Promise<Register> {
  const admin = createAdminClient();

  // Try finding an active register
  const { data: existing } = await admin
    .from("registers")
    .select("*, location:locations(name)")
    .eq("tenant_id", tenantId)
    .eq("is_active", true)
    .order("created_at")
    .limit(1)
    .maybeSingle();

  if (existing) {
    const loc = existing.location as { name: string } | null;
    return {
      id: existing.id,
      tenantId: existing.tenant_id,
      locationId: existing.location_id,
      name: existing.name,
      code: existing.code,
      isActive: existing.is_active,
      createdAt: existing.created_at,
      locationName: loc?.name ?? "Magasin",
    };
  }

  // Find a default location
  let { data: loc } = await admin
    .from("locations")
    .select("id, name")
    .eq("tenant_id", tenantId)
    .eq("is_online_default", true)
    .maybeSingle();

  if (!loc) {
    const { data: firstLoc } = await admin
      .from("locations")
      .select("id, name")
      .eq("tenant_id", tenantId)
      .limit(1)
      .maybeSingle();
    loc = firstLoc;
  }

  if (!loc) {
    throw new Error("No inventory location found for this store. Please configure at least one location.");
  }

  // Create default register
  const { data: newReg, error } = await admin
    .from("registers")
    .insert({
      tenant_id: tenantId,
      location_id: loc.id,
      name: "Caisse Principale (POS-01)",
      code: "POS-01",
      is_active: true,
    })
    .select()
    .single();

  if (error || !newReg) throw new Error(`Failed to create default register: ${error?.message}`);

  return {
    id: newReg.id,
    tenantId: newReg.tenant_id,
    locationId: newReg.location_id,
    name: newReg.name,
    code: newReg.code,
    isActive: newReg.is_active,
    createdAt: newReg.created_at,
    locationName: loc.name,
  };
}

// =====================================================================
// Cash Sessions
// =====================================================================

export async function getActiveCashSession(
  tenantId: string,
  registerId?: string
): Promise<CashSession | null> {
  const admin = createAdminClient();
  let q = admin
    .from("cash_sessions")
    .select("*, register:registers(name)")
    .eq("tenant_id", tenantId)
    .eq("status", "open");

  if (registerId) {
    q = q.eq("register_id", registerId);
  }

  const { data, error } = await q.order("opened_at", { ascending: false }).limit(1).maybeSingle();
  if (error || !data) return null;

  const reg = data.register as { name: string } | null;
  return {
    id: data.id,
    tenantId: data.tenant_id,
    registerId: data.register_id,
    openedBy: data.opened_by,
    openedAt: data.opened_at,
    openingFloatMillimes: Number(data.opening_float_millimes),
    closedBy: data.closed_by,
    closedAt: data.closed_at,
    status: data.status,
    expectedCashMillimes: Number(data.expected_cash_millimes),
    countedCashMillimes: Number(data.counted_cash_millimes),
    differenceMillimes: Number(data.difference_millimes),
    denominationCounts: (data.denomination_counts as Record<string, number>) || {},
    notes: data.notes,
    managerApprovedBy: data.manager_approved_by,
    registerName: reg?.name ?? "Caisse",
  };
}

export async function openCashSession(
  tenantId: string,
  input: {
    registerId: string;
    openingFloatMillimes: number;
    denominations?: Record<string, number>;
    actorId?: string;
  }
): Promise<string> {
  const admin = createAdminClient();
  const { data, error } = await admin.rpc("open_cash_session", {
    p_tenant_id: tenantId,
    p_register_id: input.registerId,
    p_opening_float_millimes: input.openingFloatMillimes,
    p_denominations: input.denominations || {},
    p_actor_id: input.actorId || null,
  });

  if (error) throw new Error(`Failed to open cash session: ${error.message}`);
  return data as string;
}

export async function recordCashMovement(
  tenantId: string,
  input: {
    sessionId: string;
    type: "cash_in" | "cash_out";
    amountMillimes: number;
    reason: string;
    actorId: string;
  }
): Promise<string> {
  const admin = createAdminClient();
  const { data, error } = await admin.rpc("cash_in_out", {
    p_tenant_id: tenantId,
    p_session_id: input.sessionId,
    p_type: input.type,
    p_amount_millimes: input.amountMillimes,
    p_reason: input.reason,
    p_actor_id: input.actorId,
  });

  if (error) throw new Error(`Cash movement failed: ${error.message}`);
  return data as string;
}

export async function closeCashSession(
  tenantId: string,
  input: {
    sessionId: string;
    countedCashMillimes: number;
    denominations?: Record<string, number>;
    notes?: string;
    actorId?: string;
    managerId?: string;
  }
): Promise<{ sessionId: string; differenceMillimes: number }> {
  const admin = createAdminClient();
  const { data, error } = await admin.rpc("close_cash_session", {
    p_tenant_id: tenantId,
    p_session_id: input.sessionId,
    p_counted_cash_millimes: input.countedCashMillimes,
    p_denominations: input.denominations || {},
    p_notes: input.notes || null,
    p_actor_id: input.actorId || null,
    p_manager_id: input.managerId || null,
  });

  if (error) throw new Error(`Failed to close cash session: ${error.message}`);
  const r = data as { session_id: string; difference_millimes: number };
  return {
    sessionId: r.session_id,
    differenceMillimes: Number(r.difference_millimes),
  };
}

export async function getSessionZReport(
  tenantId: string,
  sessionId: string
): Promise<ZReportData> {
  const admin = createAdminClient();
  const { data, error } = await admin.rpc("reconcile_cash_session", {
    p_tenant_id: tenantId,
    p_session_id: sessionId,
  });

  if (error || !data) throw new Error(`Failed to generate Z-Report: ${error?.message}`);

  const d = data as Record<string, unknown>;
  return {
    sessionId: d.session_id as string,
    registerName: d.register_name as string,
    status: d.status as "open" | "closed",
    openedAt: d.opened_at as string,
    closedAt: (d.closed_at as string) || null,
    openingFloatMillimes: Number(d.opening_float_millimes),
    expectedCashMillimes: Number(d.expected_cash_millimes),
    countedCashMillimes: Number(d.counted_cash_millimes),
    differenceMillimes: Number(d.difference_millimes),
    salesCount: Number(d.sales_count),
    salesTotalMillimes: Number(d.sales_total_millimes),
    cashPaymentsMillimes: Number(d.cash_payments_millimes),
    cardPaymentsMillimes: Number(d.card_payments_millimes),
    checkPaymentsMillimes: Number(d.check_payments_millimes),
    creditPaymentsMillimes: Number(d.credit_payments_millimes),
    totalTaxMillimes: Number(d.total_tax_millimes),
    totalDiscountsMillimes: Number(d.total_discounts_millimes),
    cashInMillimes: Number(d.cash_in_millimes),
    cashOutMillimes: Number(d.cash_out_millimes),
  };
}

// =====================================================================
// POS Catalog Search
// =====================================================================

export async function getPosCatalog(
  tenantId: string,
  options?: { query?: string; categoryId?: string; locationId?: string }
): Promise<PosProductItem[]> {
  const admin = createAdminClient();

  let q = admin
    .from("product_variants")
    .select(`
      id,
      product_id,
      sku,
      barcode,
      price_millimes,
      options,
      stock,
      product:products!inner(
        id,
        name,
        category_id,
        images,
        status,
        tva_rate
      )
    `)
    .eq("tenant_id", tenantId)
    .eq("product.status", "active")
    .order("sku");

  if (options?.categoryId) {
    q = q.eq("product.category_id", options.categoryId);
  }

  const { data, error } = await q;
  if (error) throw new Error(`Failed to load POS catalog: ${error.message}`);

  const results: PosProductItem[] = [];
  const search = options?.query?.toLowerCase().trim() || "";

  for (const row of (data as unknown as Record<string, unknown>[]) ?? []) {
    const p = row.product as {
      id: string;
      name: unknown;
      category_id: string | null;
      images: string[];
    };
    const opts = (row.options as Record<string, string>) || {};
    const pName = extractName(p.name);
    const sku = (row.sku as string) || null;
    const barcode = (row.barcode as string) || null;
    const label = opts.label || opts.size || opts.color || "Standard";

    // Client-side text filter if query provided
    if (search) {
      const matchName = pName.toLowerCase().includes(search);
      const matchSku = sku?.toLowerCase().includes(search);
      const matchBarcode = barcode?.toLowerCase().includes(search);
      const matchLabel = label.toLowerCase().includes(search);
      if (!matchName && !matchSku && !matchBarcode && !matchLabel) continue;
    }

    const imgIdx =
      typeof (row.options as Record<string, unknown>)?.image_index === "number"
        ? ((row.options as Record<string, unknown>).image_index as number)
        : 0;
    const imageUrl = p.images?.[imgIdx] || p.images?.[0] || null;

    results.push({
      variantId: row.id as string,
      productId: p.id,
      productName: pName,
      variantLabel: label,
      sku,
      barcode,
      priceMillimes: Number(row.price_millimes),
      stock: Number(row.stock),
      imageUrl,
      categoryId: p.category_id,
      options: opts,
    });
  }

  return results;
}

// =====================================================================
// POS Sale Execution
// =====================================================================

export async function createPosSale(
  tenantId: string,
  input: {
    registerId: string;
    sessionId: string;
    items: PosSaleItemInput[];
    payments: PosPaymentInput[];
    customerId?: string;
    discountMillimes?: number;
    discountReason?: string;
    idempotencyKey?: string;
    actorId?: string;
    managerId?: string;
  }
): Promise<PosSaleResult> {
  const admin = createAdminClient();

  const formattedItems = input.items.map((i) => ({
    variant_id: i.variantId,
    qty: i.qty,
  }));

  const formattedPayments = input.payments.map((p) => ({
    method: p.method,
    amount_millimes: p.amountMillimes,
    reference: p.reference || null,
  }));

  const { data, error } = await admin.rpc("create_pos_sale", {
    p_tenant_id: tenantId,
    p_register_id: input.registerId,
    p_session_id: input.sessionId,
    p_items: formattedItems,
    p_payments: formattedPayments,
    p_customer_id: input.customerId || null,
    p_discount_millimes: input.discountMillimes || 0,
    p_discount_reason: input.discountReason || null,
    p_idempotency_key: input.idempotencyKey || null,
    p_actor_id: input.actorId || null,
    p_manager_id: input.managerId || null,
  });

  if (error) throw new Error(`Sale creation failed: ${error.message}`);

  const r = data as {
    order_id: string;
    order_number: string;
    receipt_number: string;
    total_ttc_millimes: number;
    change_due_millimes: number;
    already_processed: boolean;
  };

  return {
    orderId: r.order_id,
    orderNumber: r.order_number,
    receiptNumber: r.receipt_number,
    totalTtcMillimes: Number(r.total_ttc_millimes),
    changeDueMillimes: Number(r.change_due_millimes),
    alreadyProcessed: Boolean(r.already_processed),
  };
}

export async function refundPosSale(
  tenantId: string,
  input: {
    orderId: string;
    sessionId: string;
    items: PosSaleItemInput[];
    reason: string;
    restock?: boolean;
    refundMethod?: "cash" | "card";
    actorId?: string;
    managerId?: string;
  }
): Promise<{ orderId: string; refundAmountMillimes: number; restocked: boolean }> {
  const admin = createAdminClient();
  const formattedItems = input.items.map((i) => ({
    variant_id: i.variantId,
    qty: i.qty,
  }));

  const { data, error } = await admin.rpc("refund_pos_sale", {
    p_tenant_id: tenantId,
    p_order_id: input.orderId,
    p_session_id: input.sessionId,
    p_items: formattedItems,
    p_reason: input.reason,
    p_restock: input.restock ?? true,
    p_refund_method: input.refundMethod || "cash",
    p_actor_id: input.actorId || null,
    p_manager_id: input.managerId || null,
  });

  if (error) throw new Error(`Refund failed: ${error.message}`);
  const r = data as { order_id: string; refund_amount_millimes: number; restocked: boolean };
  return {
    orderId: r.order_id,
    refundAmountMillimes: Number(r.refund_amount_millimes),
    restocked: Boolean(r.restocked),
  };
}

// =====================================================================
// Held Tickets
// =====================================================================

export async function holdPosTicket(
  tenantId: string,
  input: {
    registerId: string;
    ticketName: string;
    customerId?: string;
    items: unknown;
    actorId: string;
  }
): Promise<string> {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("pos_held_tickets")
    .insert({
      tenant_id: tenantId,
      register_id: input.registerId,
      ticket_name: input.ticketName,
      customer_id: input.customerId || null,
      items: input.items,
      created_by: input.actorId,
    })
    .select("id")
    .single();

  if (error || !data) throw new Error(`Failed to hold ticket: ${error?.message}`);
  return data.id;
}

export async function listHeldPosTickets(
  tenantId: string,
  registerId: string
): Promise<Array<{ id: string; ticketName: string; customerId: string | null; items: unknown; createdAt: string }>> {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("pos_held_tickets")
    .select("id, ticket_name, customer_id, items, created_at")
    .eq("tenant_id", tenantId)
    .eq("register_id", registerId)
    .order("created_at", { ascending: false });

  if (error) throw new Error(`Failed to list held tickets: ${error.message}`);
  return (data ?? []).map((t) => ({
    id: t.id,
    ticketName: t.ticket_name,
    customerId: t.customer_id,
    items: t.items,
    createdAt: t.created_at,
  }));
}

export async function deleteHeldPosTicket(tenantId: string, ticketId: string): Promise<void> {
  const admin = createAdminClient();
  const { error } = await admin
    .from("pos_held_tickets")
    .delete()
    .eq("id", ticketId)
    .eq("tenant_id", tenantId);

  if (error) throw new Error(`Failed to delete held ticket: ${error.message}`);
}

// =====================================================================
// Customer Credit Management (Carnet de crédit / آجل)
// =====================================================================

export async function listCustomerCreditBalances(
  tenantId: string,
  search?: string
): Promise<CustomerCreditSummary[]> {
  const admin = createAdminClient();
  let q = admin
    .from("customers")
    .select("id, full_name, phone, email, credit_limit_millimes, current_credit_balance_millimes")
    .eq("tenant_id", tenantId)
    .order("full_name");

  if (search && search.trim().length > 0) {
    const s = search.trim();
    q = q.or(`full_name.ilike.%${s}%,phone.ilike.%${s}%`);
  }

  const { data, error } = await q;
  if (error) throw new Error(`Failed to list customers: ${error.message}`);

  return (data ?? []).map((c) => {
    const limit = Number(c.credit_limit_millimes || 0);
    const balance = Number(c.current_credit_balance_millimes || 0);
    return {
      id: c.id,
      name: c.full_name,
      phone: c.phone,
      email: c.email,
      creditLimitMillimes: limit,
      currentCreditBalanceMillimes: balance,
      availableCreditMillimes: Math.max(0, limit - balance),
    };
  });
}

export async function getCustomerCreditHistory(
  tenantId: string,
  customerId: string
): Promise<CustomerLedgerEntry[]> {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("customer_ledger_entries")
    .select("*")
    .eq("tenant_id", tenantId)
    .eq("customer_id", customerId)
    .order("created_at", { ascending: false });

  if (error) throw new Error(`Failed to fetch credit history: ${error.message}`);

  return (data ?? []).map((e) => ({
    id: e.id,
    customerId: e.customer_id,
    entryType: e.entry_type,
    amountMillimes: Number(e.amount_millimes),
    balanceAfterMillimes: Number(e.balance_after_millimes),
    referenceType: e.reference_type,
    referenceId: e.reference_id,
    notes: e.notes,
    createdAt: e.created_at,
  }));
}

export async function updateCustomerCreditLimit(
  tenantId: string,
  customerId: string,
  limitMillimes: number,
  _actorId?: string
): Promise<void> {
  const admin = createAdminClient();
  const { error } = await admin
    .from("customers")
    .update({ credit_limit_millimes: limitMillimes })
    .eq("id", customerId)
    .eq("tenant_id", tenantId);

  if (error) throw new Error(`Failed to update credit limit: ${error.message}`);
}

export async function receiveCustomerCreditPayment(
  tenantId: string,
  input: {
    customerId: string;
    sessionId?: string;
    amountMillimes: number;
    method?: PaymentMethod;
    reference?: string;
    actorId?: string;
  }
): Promise<{ customerId: string; newBalanceMillimes: number }> {
  const admin = createAdminClient();
  const { data, error } = await admin.rpc("receive_customer_payment", {
    p_tenant_id: tenantId,
    p_customer_id: input.customerId,
    p_session_id: input.sessionId || null,
    p_amount_millimes: input.amountMillimes,
    p_method: input.method || "cash",
    p_reference: input.reference || null,
    p_actor_id: input.actorId || null,
  });

  if (error) throw new Error(`Payment reception failed: ${error.message}`);
  const r = data as { customer_id: string; new_balance_millimes: number };
  return {
    customerId: r.customer_id,
    newBalanceMillimes: Number(r.new_balance_millimes),
  };
}
