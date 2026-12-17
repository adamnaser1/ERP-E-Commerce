"use server";
import { z } from "zod";
import { requireAdmin } from "@/lib/admin/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { logAudit } from "@/lib/audit";
import { parseMillimes } from "@/lib/money";
import { TVA_RATES } from "@/lib/validation/product";

const schema = z.object({
  name: z.string().trim().min(2).max(80),
  memberDiscount: z.number().min(0).max(100).default(0),
  shippingFee: z.string().trim(),
  freeOver: z.string().trim(),
  shippingTva: z.number().refine((n) => (TVA_RATES as readonly number[]).includes(n)),
  legalName: z.string().trim().max(120),
  taxId: z.string().trim().max(40).regex(/^[A-Za-z0-9/ .-]*$/),
  tradeRegister: z.string().trim().max(40),
  address: z.string().trim().max(300),
  phone: z.string().trim().max(30),
  email: z.string().trim().max(254).refine((v) => v === "" || z.string().email().safeParse(v).success),
  timbre: z.string().trim(),
  invoiceFooter: z.string().trim().max(500),
});
export type SettingsResult = { ok: true } | { ok: false; error: "validation" | "failed" };

export async function saveSettingsAction(input: unknown): Promise<SettingsResult> {
  const { supabase, tenant, userId } = await requireAdmin(["owner"]);
  const parsed = schema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "validation" };
  const d = parsed.data;

  const fee = d.shippingFee === "" ? 0 : parseMillimes(d.shippingFee);
  const free = d.freeOver === "" ? null : parseMillimes(d.freeOver);
  const timbre = d.timbre === "" ? 0 : parseMillimes(d.timbre);
  if (fee === null || (d.freeOver !== "" && free === null) || timbre === null) return { ok: false, error: "validation" };
  const nul = (v: string) => (v === "" ? null : v);

  const admin = createAdminClient();
  const { error } = await admin.from("tenants").update({
    name: d.name,
    member_discount_percent: d.memberDiscount,
    shipping_fee_millimes: fee, free_shipping_over_millimes: free, shipping_tva_rate: d.shippingTva,
    legal_name: nul(d.legalName), tax_id: nul(d.taxId), trade_register: nul(d.tradeRegister), address: nul(d.address),
    phone: nul(d.phone), email: nul(d.email), timbre_fiscal_millimes: timbre, invoice_footer: nul(d.invoiceFooter),
  }).eq("id", tenant.id);
  if (error) { console.error("save settings failed", error.message); return { ok: false, error: "failed" }; }

  await logAudit({ tenantId: tenant.id, actorId: userId, action: "settings.update", entity: "tenant", entityId: tenant.id, diff: { shipping: fee, freeOver: free, shippingTva: d.shippingTva } });
  return { ok: true };
}
