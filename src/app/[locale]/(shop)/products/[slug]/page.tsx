import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { getTenant } from "@/lib/tenant";
import { getProduct } from "@/lib/shop/data";
import { ProductView } from "@/components/shop/ProductView";
import { ProductReviews } from "@/components/shop/ProductReviews";

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export async function generateMetadata({ params }: { params: Promise<{ locale: string; slug: string }> }): Promise<Metadata> {
  const { locale, slug } = await params;
  const tenant = await getTenant();
  if (!tenant || !SLUG.test(slug)) return {};
  const p = await getProduct(tenant.id, slug, locale, tenant.default_locale);
  if (!p) return {};
  const title = p.seoTitle || p.name;
  const description = (p.seoDescription || p.description).slice(0, 160);
  const shareImage = p.ogImage || p.images[0] || undefined;
  return {
    title,
    description,
    openGraph: {
      title: `${title} · ${tenant.name}`,
      description,
      images: shareImage ? [shareImage] : undefined,
      type: "website",
    },
    twitter: {
      card: shareImage ? "summary_large_image" : "summary",
      title: `${title} · ${tenant.name}`,
      description,
      images: shareImage ? [shareImage] : undefined,
    },
  };
}

export default async function ProductPage({ params }: { params: Promise<{ locale: string; slug: string }> }) {
  const { locale, slug } = await params;
  setRequestLocale(locale);
  const tenant = await getTenant();
  if (!tenant || !SLUG.test(slug)) notFound();
  const p = await getProduct(tenant.id, slug, locale, tenant.default_locale);
  if (!p || p.variants.length === 0) notFound();
  const t = await getTranslations("shop.product");
  const tc = await getTranslations("shop.common");

  const prices = p.variants.map((v) => v.price / 1000);
  const jsonLd = {
    "@context": "https://schema.org", "@type": "Product", name: p.name, description: p.description || undefined, image: p.images,
    offers: {
      "@type": "AggregateOffer", priceCurrency: tenant.currency, lowPrice: Math.min(...prices), highPrice: Math.max(...prices), offerCount: p.variants.length,
      availability: p.variants.some((v) => v.stock === null || v.stock > 0) ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
    },
  };

  const translations = {
    back: t("back"),
    description: t("description"),
    cod: t("cod"),
    delivery: t("delivery"),
    chooseOption: t("chooseOption"),
    standard: t("standard"),
    lowStock: t("lowStock", { count: 5 }),
    soldOut: tc("soldOut"),
    addToCart: tc("addToCart"),
    added: tc("added"),
    inStock: tc("inStock"),
    color: t("color"),
    size: t("size"),
    clothingSize: t("clothingSize"),
    shoeSize: t("shoeSize"),
    selectSize: t("selectSize"),
    selectColor: t("selectColor"),
  };

  return (
    <main className="mx-auto max-w-6xl px-4 sm:px-6 py-4 sm:py-8 space-y-4 sm:space-y-6 pb-28 md:pb-10">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
      <div>
        <Link
          href="/products"
          className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-500 hover:text-slate-900 transition underline"
        >
          ← {t("back")}
        </Link>
      </div>

      <ProductView
        product={p}
        tenantId={tenant.id}
        currency={tenant.currency}
        locale={locale}
        translations={translations}
      />

      <ProductReviews productId={p.id} locale={locale} />
    </main>
  );
}
