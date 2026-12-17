import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { decryptCreds } from "./crypto";
import { KonnectAdapter } from "./konnect";
import { FlouciAdapter } from "./flouci";
import { PaymeeAdapter } from "./paymee";
import type { PaymentAdapter } from "./adapter";

type ProviderRow = {
  provider: string;
  enabled: boolean;
  mode: "sandbox" | "live";
  encrypted_creds: string | null;
  payment_timeout_minutes: number;
};

export async function getProviderAdapter(
  tenantId: string,
  provider: string
): Promise<PaymentAdapter | null> {
  const { data, error } = await createAdminClient()
    .from("tenant_payment_providers")
    .select("provider, enabled, mode, encrypted_creds, payment_timeout_minutes")
    .eq("tenant_id", tenantId)
    .eq("provider", provider)
    .maybeSingle();

  if (error || !data) return null;
  const row = data as ProviderRow;
  if (!row.enabled || !row.encrypted_creds) return null;

  try {
    const credsJson = await decryptCreds(row.encrypted_creds);
    const creds = JSON.parse(credsJson) as Record<string, string>;

    if (provider === "konnect") {
      if (!creds.api_key || !creds.wallet_id) return null;
      return new KonnectAdapter(
        { api_key: creds.api_key, wallet_id: creds.wallet_id },
        row.mode
      );
    }

    if (provider === "flouci") {
      return new FlouciAdapter(
        { app_token: creds.app_token || "", app_secret: creds.app_secret || "" },
        row.mode
      );
    }

    if (provider === "paymee") {
      return new PaymeeAdapter(
        { api_key: creds.api_key || "", vendor_id: creds.vendor_id || "" },
        row.mode
      );
    }
  } catch (err) {
    console.error(`Failed to load payment adapter for ${provider}:`, err);
    return null;
  }

  return null;
}

export async function getEnabledProviders(tenantId: string): Promise<string[]> {
  const { data, error } = await createAdminClient()
    .from("tenant_payment_providers")
    .select("provider, encrypted_creds")
    .eq("tenant_id", tenantId)
    .eq("enabled", true);

  if (error || !data) return [];
  // Only include providers that have credentials configured
  return data
    .filter((r: { provider: string; encrypted_creds: string | null }) => !!r.encrypted_creds)
    .map((r: { provider: string }) => r.provider);
}

export async function getProviderTimeout(
  tenantId: string,
  provider: string
): Promise<number> {
  const { data } = await createAdminClient()
    .from("tenant_payment_providers")
    .select("payment_timeout_minutes")
    .eq("tenant_id", tenantId)
    .eq("provider", provider)
    .maybeSingle();

  return (data as { payment_timeout_minutes?: number } | null)?.payment_timeout_minutes ?? 30;
}

