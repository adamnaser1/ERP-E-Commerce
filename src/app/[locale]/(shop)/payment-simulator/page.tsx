import type { Metadata } from "next";
import { setRequestLocale } from "next-intl/server";
import { PaymentSimulatorClient } from "./PaymentSimulatorClient";

export const metadata: Metadata = {
  title: "Simulateur Konnect Sandbox",
  robots: { index: false, follow: false },
};

export default async function PaymentSimulatorPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{
    orderId?: string;
    provider?: string;
    ref?: string;
    amount?: string;
    tenant?: string;
  }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const { orderId, provider, ref, amount, tenant } = await searchParams;

  return (
    <main className="mx-auto flex max-w-xl flex-col items-center gap-6 px-4 py-12">
      <PaymentSimulatorClient
        orderId={orderId || ""}
        provider={provider || "konnect"}
        refStr={ref || ""}
        amountMillimes={Number(amount) || 0}
        tenantId={tenant || ""}
      />
    </main>
  );
}

