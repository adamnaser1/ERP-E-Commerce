import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { CartView } from "@/components/shop/CartView";

export const metadata: Metadata = { robots: { index: false } };

export default async function CartPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("shop.cart");
  return (
    <main className="mx-auto max-w-6xl px-5 py-10">
      <h1 className="mb-6 font-heading text-4xl">{t("title")}</h1>
      <CartView />
    </main>
  );
}
