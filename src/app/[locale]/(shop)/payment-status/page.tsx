import type { Metadata } from "next";
import { setRequestLocale } from "next-intl/server";
import { PaymentStatusClient } from "./PaymentStatusClient";

export const metadata: Metadata = {
  title: "Statut du paiement",
  robots: { index: false, follow: false },
};

export default async function PaymentStatusPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ orderId?: string; provider?: string; status?: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const { orderId, provider, status } = await searchParams;

  return (
    <main className="mx-auto flex max-w-xl flex-col items-center gap-6 px-5 py-24 text-center">
      <PaymentStatusClient
        orderId={orderId ?? null}
        provider={provider ?? null}
        initialFailed={status === "failed"}
      />
    </main>
  );
}

