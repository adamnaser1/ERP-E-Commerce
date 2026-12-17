"use server";
import { z } from "zod";
import { requireAdmin } from "@/lib/admin/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { logAudit } from "@/lib/audit";
import { encryptCreds, decryptCreds } from "@/lib/payments/crypto";
import { KonnectAdapter } from "@/lib/payments/konnect";
import { FlouciAdapter } from "@/lib/payments/flouci";
import { PaymeeAdapter } from "@/lib/payments/paymee";

const PROVIDERS = ["konnect", "flouci", "paymee"] as const;
export type PaymentProviderName = (typeof PROVIDERS)[number];

const saveSchema = z.object({
  provider: z.enum(PROVIDERS),
  enabled: z.boolean(),
  mode: z.enum(["sandbox", "live"]),
  apiKey: z.string().trim().max(250).optional(),
  walletId: z.string().trim().max(250).optional(),
  paymentTimeout: z.number().int().min(5).max(1440).default(30),
});

export type PaymentProviderResult =
  | { ok: true }
  | { ok: false; error: string };

export async function savePaymentProviderAction(
  input: unknown
): Promise<PaymentProviderResult> {
  const { tenant, userId } = await requireAdmin(["owner"]);
  const parsed = saveSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "validation" };
  const d = parsed.data;

  const admin = createAdminClient();

  let encryptedCreds: string | null = null;
  if (d.apiKey && d.walletId) {
    let credsObj: Record<string, string> = {};
    if (d.provider === "konnect") {
      credsObj = { api_key: d.apiKey, wallet_id: d.walletId };
    } else if (d.provider === "flouci") {
      credsObj = { app_token: d.apiKey, app_secret: d.walletId };
    } else if (d.provider === "paymee") {
      credsObj = { api_key: d.apiKey, vendor_id: d.walletId };
    }
    encryptedCreds = await encryptCreds(JSON.stringify(credsObj));
  } else {
    // If not provided in form, preserve existing credentials
    const { data: existing } = await admin
      .from("tenant_payment_providers")
      .select("encrypted_creds")
      .eq("tenant_id", tenant.id)
      .eq("provider", d.provider)
      .maybeSingle();

    encryptedCreds = (existing as { encrypted_creds?: string } | null)?.encrypted_creds ?? null;
  }

  const { error } = await admin
    .from("tenant_payment_providers")
    .upsert(
      {
        tenant_id: tenant.id,
        provider: d.provider,
        enabled: d.enabled,
        mode: d.mode,
        encrypted_creds: encryptedCreds,
        payment_timeout_minutes: d.paymentTimeout,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "tenant_id,provider" }
    );

  if (error) {
    console.error("Save payment provider error:", error.message);
    return { ok: false, error: "failed" };
  }

  await logAudit({
    tenantId: tenant.id,
    actorId: userId,
    action: "payment_provider.update",
    entity: "tenant_payment_providers",
    diff: { provider: d.provider, enabled: d.enabled, mode: d.mode, timeout: d.paymentTimeout },
  });

  return { ok: true };
}

export type ProviderStatusInfo = {
  provider: PaymentProviderName;
  enabled: boolean;
  mode: "sandbox" | "live";
  hasCredentials: boolean;
  paymentTimeout: number;
};

export async function getPaymentProvidersAction(): Promise<{
  providers: ProviderStatusInfo[];
}> {
  const { supabase, tenant } = await requireAdmin(["owner"]);
  const { data } = await supabase
    .from("tenant_payment_providers")
    .select("provider, enabled, mode, encrypted_creds, payment_timeout_minutes")
    .eq("tenant_id", tenant.id);

  const rows = (data ?? []) as Array<{
    provider: PaymentProviderName;
    enabled: boolean;
    mode: "sandbox" | "live";
    encrypted_creds: string | null;
    payment_timeout_minutes: number;
  }>;

  const result: ProviderStatusInfo[] = PROVIDERS.map((p) => {
    const row = rows.find((r) => r.provider === p);
    return {
      provider: p,
      enabled: row?.enabled ?? false,
      mode: row?.mode ?? "sandbox",
      hasCredentials: !!row?.encrypted_creds,
      paymentTimeout: row?.payment_timeout_minutes ?? 30,
    };
  });

  return { providers: result };
}

export async function testPaymentProviderAction(
  provider: PaymentProviderName
): Promise<{ ok: boolean; message: string }> {
  const { tenant } = await requireAdmin(["owner"]);
  const admin = createAdminClient();

  const { data } = await admin
    .from("tenant_payment_providers")
    .select("mode, encrypted_creds")
    .eq("tenant_id", tenant.id)
    .eq("provider", provider)
    .maybeSingle();

  const row = data as { mode: "sandbox" | "live"; encrypted_creds: string | null } | null;
  if (!row || !row.encrypted_creds) {
    return { ok: false, message: "Veuillez d'abord enregistrer vos identifiants API." };
  }

  try {
    const credsJson = await decryptCreds(row.encrypted_creds);
    const creds = JSON.parse(credsJson) as Record<string, string>;

    if (provider === "konnect") {
      const k = (creds.api_key || "").toLowerCase().trim();
      if (k === "demo" || k === "test" || k.startsWith("demo_")) {
        return {
          ok: true,
          message: "Simulateur Sandbox Konnect actif ✓ (La clé 'demo' est prête pour tester le tunnel de commande)",
        };
      }

      const adapter = new KonnectAdapter(
        { api_key: creds.api_key, wallet_id: creds.wallet_id },
        row.mode
      );

      try {
        await adapter.init({
          orderId: "00000000-0000-0000-0000-000000000000",
          orderNumber: 0,
          totalMillimes: 1000,
          currency: "TND",
          customer: { name: "Test Admin", phone: "20123456", email: "test@shop.tn" },
          webhookUrl: "https://example.com/api/webhook",
          successUrl: "https://example.com/success",
          failUrl: "https://example.com/fail",
        });
        return { ok: true, message: "Connexion Konnect validée avec succès ! (Test sandbox réussi)" };
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : String(err);
        if (msg.includes("401") || msg.includes("AUTHENTICATE_TOKEN_INVALID") || msg.includes("Invalid Api Key")) {
          return {
            ok: false,
            message: "Clé API Konnect refusée (401: Invalid Api Key). Vérifiez vos clés sur console.konnect.network ou tapez 'demo' pour le simulateur.",
          };
        }
        if (msg.includes("400") || msg.includes("422") || msg.includes("wallet")) {
          return { ok: true, message: `Clé API valide (Réponse passerelle: ${msg})` };
        }
        return { ok: false, message: `Échec du test Konnect : ${msg}` };
      }
    }

    if (provider === "flouci") {
      const t = (creds.app_token || "").toLowerCase().trim();
      if (t === "demo" || t === "test" || t.startsWith("demo_")) {
        return {
          ok: true,
          message: "Simulateur Sandbox Flouci actif ✓ (Prêt pour tester le tunnel de paiement Flouci)",
        };
      }

      const adapter = new FlouciAdapter(
        { app_token: creds.app_token, app_secret: creds.app_secret },
        row.mode
      );

      try {
        await adapter.init({
          orderId: "00000000-0000-0000-0000-000000000000",
          orderNumber: 0,
          totalMillimes: 1000,
          currency: "TND",
          customer: { name: "Test Admin", phone: "20123456", email: "test@shop.tn" },
          webhookUrl: "https://example.com/api/webhook",
          successUrl: "https://example.com/success",
          failUrl: "https://example.com/fail",
        });
        return { ok: true, message: "Connexion Flouci validée avec succès !" };
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : String(err);
        return { ok: false, message: `Échec Flouci : ${msg}` };
      }
    }

    if (provider === "paymee") {
      const k = (creds.api_key || "").toLowerCase().trim();
      if (k === "demo" || k === "test" || k.startsWith("demo_")) {
        return {
          ok: true,
          message: "Simulateur Sandbox Paymee actif ✓ (Prêt pour tester le tunnel de paiement Paymee)",
        };
      }

      const adapter = new PaymeeAdapter(
        { api_key: creds.api_key, vendor_id: creds.vendor_id },
        row.mode
      );

      try {
        await adapter.init({
          orderId: "00000000-0000-0000-0000-000000000000",
          orderNumber: 0,
          totalMillimes: 1000,
          currency: "TND",
          customer: { name: "Test Admin", phone: "20123456", email: "test@shop.tn" },
          webhookUrl: "https://example.com/api/webhook",
          successUrl: "https://example.com/success",
          failUrl: "https://example.com/fail",
        });
        return { ok: true, message: "Connexion Paymee validée avec succès !" };
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : String(err);
        return { ok: false, message: `Échec Paymee : ${msg}` };
      }
    }

    return { ok: false, message: `Passerelle ${provider} non reconnue.` };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    return { ok: false, message: `Erreur: ${msg}` };
  }
}

export async function markOrderPaidAction(input: {
  orderId: string;
  reason: string;
}): Promise<PaymentProviderResult> {
  const { tenant, userId } = await requireAdmin(["owner", "admin"]);
  const admin = createAdminClient();

  const { data: order } = await admin
    .from("orders")
    .select("id, payment_status, total_millimes")
    .eq("id", input.orderId)
    .eq("tenant_id", tenant.id)
    .maybeSingle();

  if (!order) return { ok: false, error: "not_found" };

  const { error } = await admin
    .from("orders")
    .update({ payment_status: "paid" })
    .eq("id", input.orderId)
    .eq("tenant_id", tenant.id);

  if (error) return { ok: false, error: "failed" };

  // Upsert or update payment row
  const { data: existingPayment } = await admin
    .from("payments")
    .select("id")
    .eq("order_id", input.orderId)
    .eq("tenant_id", tenant.id)
    .maybeSingle();

  if (existingPayment) {
    await admin
      .from("payments")
      .update({
        status: "paid",
        raw_payload: {
          manual_mark: true,
          reason: input.reason,
          marked_by: userId,
          timestamp: new Date().toISOString(),
        },
      })
      .eq("id", existingPayment.id);
  } else {
    await admin.from("payments").insert({
      tenant_id: tenant.id,
      order_id: input.orderId,
      provider: "manual",
      provider_ref: `manual-${Date.now()}`,
      amount_millimes: (order as { total_millimes: number }).total_millimes,
      status: "paid",
      raw_payload: {
        manual_mark: true,
        reason: input.reason,
        marked_by: userId,
        timestamp: new Date().toISOString(),
      },
    });
  }

  await logAudit({
    tenantId: tenant.id,
    actorId: userId,
    action: "payment.mark_paid",
    entity: "order",
    entityId: input.orderId,
    diff: { reason: input.reason },
  });

  return { ok: true };
}
