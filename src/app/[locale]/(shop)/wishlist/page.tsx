import { setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { getTenant } from "@/lib/tenant";
import { listProducts } from "@/lib/shop/data";
import { WishlistClient } from "./WishlistClient";

export default async function WishlistPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const tenant = await getTenant();
  if (!tenant) notFound();

  const { items } = await listProducts({
    tenantId: tenant.id,
    locale,
    defaultLocale: tenant.default_locale,
    offset: 0,
    limit: 100,
  });

  return (
    <main className="mx-auto max-w-6xl px-4 sm:px-6 py-10 space-y-6">
      <WishlistClient
        products={items}
        locale={locale}
        currency={tenant.currency}
        tenantId={tenant.id}
      />
    </main>
  );
}

