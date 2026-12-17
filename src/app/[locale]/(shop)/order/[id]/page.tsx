import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { z } from "zod";
import { Link } from "@/i18n/navigation";
import { getTenant } from "@/lib/tenant";
import { getPublicOrder } from "@/lib/shop/data";
import { formatMillimes } from "@/lib/money";
import { SuccessMark } from "@/components/shop/SuccessMark";

export const metadata: Metadata = { robots: { index: false, follow: false } };

export default async function OrderPage({ params }: { params: Promise<{ locale: string; id: string }> }) {
  const { locale, id } = await params;
  setRequestLocale(locale);
  if (!z.string().uuid().safeParse(id).success) notFound();
  const tenant = await getTenant();
  if (!tenant) notFound();
  const order = await getPublicOrder(tenant.id, id);
  if (!order) notFound();
  const t = await getTranslations("shop.order");
  const money = (m: number) => formatMillimes(m, locale, tenant.currency);

  return (
    <main className="mx-auto flex max-w-2xl flex-col items-center gap-6 px-5 py-14 text-center">
      <SuccessMark />
      <h1 className="font-heading text-4xl">{t("thanks")}</h1>
      <p className="text-foreground/70">{t("number")} <span className="font-semibold" dir="ltr">#{order.number}</span> · {t(`status.${order.status}`)}</p>
      {order.paymentMethod === "cod" && <p className="rounded-theme bg-surface p-4 text-sm">{t("codMessage", { total: money(order.total), city: order.city })}</p>}

      <section className="w-full rounded-theme border bg-background p-5 text-start">
        <h2 className="mb-3 font-medium">{t("items")}</h2>
        <ul className="flex flex-col gap-2 text-sm">
          {order.items.map((i, k) => (
            <li key={k} className="flex justify-between gap-3">
              <span className="min-w-0 flex-1">{i.name} <span className="text-foreground/50">× {i.qty}</span></span><span>{money(i.total)}</span>
            </li>
          ))}
        </ul>
        <div className="mt-4 flex flex-col gap-1 border-t pt-3 text-sm">
          {order.discount > 0 && <div className="flex justify-between"><span>{t("discount")}</span><span>−{money(order.discount)}</span></div>}
          <div className="flex justify-between"><span>{t("shipping")}</span><span>{order.shipping === 0 ? t("free") : money(order.shipping)}</span></div>
          <div className="flex justify-between text-lg font-semibold"><span>{t("total")}</span><span>{money(order.total)}</span></div>
        </div>
      </section>
      <Link href="/products" className="rounded-theme bg-primary px-8 py-3 text-on-primary">{t("continue")}</Link>
    </main>
  );
}
