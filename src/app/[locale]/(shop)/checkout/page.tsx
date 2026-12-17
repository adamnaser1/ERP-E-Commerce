import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { CheckoutForm } from "@/components/shop/CheckoutForm";
import { getCurrentCustomer } from "@/lib/shop/customer";
import { getTenant } from "@/lib/tenant";
import { getEnabledProviders } from "@/lib/payments/registry";
import { createAdminClient } from "@/lib/supabase/admin";

export const metadata: Metadata = { robots: { index: false } };

export default async function CheckoutPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("shop.checkout");
  const [customer, tenant] = await Promise.all([
    getCurrentCustomer(),
    getTenant(),
  ]);

  const [enabledProviders, loyaltyRes] = tenant
    ? await Promise.all([
        getEnabledProviders(tenant.id),
        createAdminClient()
          .from("loyalty_settings")
          .select("enabled, millimes_per_point, min_redeem_points")
          .eq("tenant_id", tenant.id)
          .maybeSingle(),
      ])
    : [[], { data: null }];

  const loyaltySettings = {
    enabled: loyaltyRes.data?.enabled ?? true,
    millimesPerPoint: Number(loyaltyRes.data?.millimes_per_point ?? 50),
    minRedeemPoints: Number(loyaltyRes.data?.min_redeem_points ?? 20),
  };

  return (
    <main className="mx-auto max-w-6xl px-5 py-10">
      <h1 className="mb-6 font-heading text-4xl">{t("title")}</h1>
      <CheckoutForm
        initialCustomer={customer}
        enabledProviders={enabledProviders}
        loyaltySettings={loyaltySettings}
      />
    </main>
  );
}
