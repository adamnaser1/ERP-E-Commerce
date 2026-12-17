import { notFound } from "next/navigation";
import { NextIntlClientProvider } from "next-intl";
import { getMessages, getTranslations, setRequestLocale } from "next-intl/server";
import { getTenant } from "@/lib/tenant";
import { getThemeFx } from "@/lib/theme";
import { getCategories } from "@/lib/shop/data";
import { FxProvider } from "@/lib/shop/fx";
import { CartProvider } from "@/lib/shop/cart";
import { WishlistProvider } from "@/lib/shop/wishlist";
import { CartDrawerProvider } from "@/lib/shop/cartDrawer";
import { ShopHeader } from "@/components/shop/ShopHeader";
import { Ambient3DBackground } from "@/components/shop/Ambient3DBackground";
import { CartToast } from "@/components/shop/CartToast";
import { CartDrawer } from "@/components/shop/CartDrawer";
import { QuickViewProvider } from "@/components/shop/ProductQuickView";
import { AnnouncementTicker } from "@/components/shop/AnnouncementTicker";
import { ShopFooter } from "@/components/shop/ShopFooter";
import { WhatsAppButton } from "@/components/shop/WhatsAppButton";
import { AIAssistant } from "@/components/shop/AIAssistant";
import { AnalyticsTracker } from "@/components/shop/AnalyticsTracker";

export default async function ShopLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const tenant = await getTenant();
  if (!tenant) notFound();

  const [messages, t, allCats] = await Promise.all([
    getMessages(),
    getTranslations("shop.footer"),
    getCategories(tenant.id, locale, tenant.default_locale),
  ]);

  const tokens = tenant.theme?.tokens as { ticker?: string[] } | undefined;

  return (
    <NextIntlClientProvider locale={locale} messages={messages}>
      <FxProvider value={getThemeFx(tenant.theme?.tokens)}>
        <CartProvider tenantId={tenant.id}>
          <CartDrawerProvider>
            <QuickViewProvider>
            <WishlistProvider>
              <Ambient3DBackground />
              <AnnouncementTicker memberDiscount={5} customMessages={tokens?.ticker} />
              <ShopHeader
                name={tenant.name}
                logoUrl={tenant.theme?.logo_url ?? null}
                locales={tenant.locales}
                categories={allCats}
              />
              <div className="min-h-[70dvh]">{children}</div>
              <ShopFooter shopName={tenant.name} paymentText={t("payment")} phone="25452145" />
              <CartToast />
              <CartDrawer />
              <WhatsAppButton shopName={tenant.name} phone="25452145" />
              <AIAssistant shopName={tenant.name} currency={tenant.currency} locale={locale} />
              <AnalyticsTracker tenantId={tenant.id} />
            </WishlistProvider>
            </QuickViewProvider>
          </CartDrawerProvider>
        </CartProvider>
      </FxProvider>
    </NextIntlClientProvider>
  );
}
