import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { getTenant } from "@/lib/tenant";
import { getCategories, listProducts } from "@/lib/shop/data";
import { HeroSlider } from "@/components/shop/HeroSlider";
import { ProductCard } from "@/components/shop/ProductCard";
import { Reveal } from "@/components/shop/Reveal";
import { Tilt3D } from "@/components/shop/Tilt3D";
import { getCardAspectClass, normalizeShopTypes, type CardAspect } from "@/lib/shop-types";

export default async function Home({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const tenant = await getTenant();
  if (!tenant) notFound();
  const t = await getTranslations("shop.home");

  const [cats, featured] = await Promise.all([
    getCategories(tenant.id, locale, tenant.default_locale),
    listProducts({ tenantId: tenant.id, locale, defaultLocale: tenant.default_locale, limit: 8 }),
  ]);
  const tops = cats.filter((c) => !c.parent_id).slice(0, 6);

  const customSlides = (tenant.theme?.tokens as { slides?: any[] })?.slides;

  const trustBadges = [
    {
      key: "cod" as const,
      icon: (
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4">
          <rect x="2" y="6" width="20" height="12" rx="2" />
          <circle cx="12" cy="12" r="2" />
          <path d="M6 12h.01M18 12h.01" />
        </svg>
      ),
    },
    {
      key: "delivery" as const,
      icon: (
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4">
          <path d="M5 18H3c-.6 0-1-.4-1-1V7c0-.6.4-1 1-1h10c.6 0 1 .4 1 1v11" />
          <path d="M14 9h4l4 4v4c0 .6-.4 1-1 1h-2" />
          <circle cx="7" cy="18" r="2" />
          <circle cx="17" cy="18" r="2" />
        </svg>
      ),
    },
    {
      key: "secure" as const,
      icon: (
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4">
          <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
          <path d="M7 11V7a5 5 0 0 1 10 0v4" />
        </svg>
      ),
    },
  ];

  return (
    <div className="space-y-16 pb-20">
      <HeroSlider shopName={tenant.name} memberDiscount={5} customSlides={customSlides} />

      {/* Categories section */}
      {tops.length > 0 && (
        <section className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="flex items-end justify-between mb-8">
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Explorer
              </span>
              <h2 className="font-heading text-2xl sm:text-3xl font-bold text-slate-900 mt-1">
                {t("categories")}
              </h2>
            </div>
            <Link
              href="/products"
              className="text-xs font-bold text-slate-600 hover:text-primary transition underline"
            >
              {t("viewAll")} →
            </Link>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-3 gap-4 sm:gap-6">
            {tops.map((c, i) => (
              <Reveal key={c.id} delay={i * 0.06}>
                <Tilt3D>
                <Link
                  href={`/products?category=${c.slug}`}
                  className="group relative flex h-40 sm:h-48 flex-col justify-between overflow-hidden rounded-3xl border border-slate-200/80 bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 p-6 shadow-sm transition-all duration-300 hover:shadow-xl hover:-translate-y-1"
                >
                  {/* Category Image if present */}
                  {c.image_url ? (
                    <img
                      src={c.image_url}
                      alt={c.name}
                      className="absolute inset-0 size-full object-cover opacity-50 transition-transform duration-700 ease-out group-hover:scale-110"
                    />
                  ) : (
                    <div className="absolute -right-6 -bottom-6 size-36 rounded-full bg-white/5 blur-xl group-hover:bg-primary/20 transition-all duration-500" />
                  )}

                  {/* Gradient Overlay */}
                  <div className="absolute inset-0 bg-gradient-to-t from-slate-950/80 via-slate-950/30 to-transparent" />

                  {/* Top Pill */}
                  <div className="relative z-10 flex items-center justify-between">
                    <span className="rounded-full bg-white/10 px-3 py-1 text-[11px] font-semibold text-white/90 backdrop-blur-md">
                      Catégorie
                    </span>
                    <span className="flex h-8 w-8 items-center justify-center rounded-full bg-white/10 text-white backdrop-blur-md transition-transform group-hover:scale-110 group-hover:bg-white group-hover:text-slate-900">
                      ↗
                    </span>
                  </div>

                  {/* Bottom Title */}
                  <div className="relative z-10">
                    <span className="font-heading text-lg sm:text-xl font-bold tracking-tight text-white transition-transform group-hover:translate-x-1 inline-block">
                      {c.name}
                    </span>
                  </div>
                </Link>
                </Tilt3D>
              </Reveal>
            ))}
          </div>
        </section>
      )}

      {/* Featured Products Section */}
      <section className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="mb-8 flex items-end justify-between border-b border-slate-200/80 pb-5">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-primary">
              Sélection du moment
            </span>
            <h2 className="font-heading text-2xl sm:text-3xl font-bold text-slate-900 mt-1">
              {t("featured")}
            </h2>
          </div>
          <Link
            href="/products"
            className="group flex items-center gap-1.5 text-xs font-bold text-slate-600 hover:text-slate-950 transition"
          >
            <span>{t("viewAll")}</span>
            <span className="transition-transform group-hover:translate-x-0.5">→</span>
          </Link>
        </div>

        {featured.items.length === 0 ? (
          <p className="py-16 text-center text-xs text-slate-400">
            Aucun produit en vedette pour le moment.
          </p>
        ) : (
          <div className="grid grid-cols-2 gap-4 sm:gap-6 md:grid-cols-3 lg:grid-cols-4">
            {featured.items.map((p, i) => {
              const tokens = tenant.theme?.tokens as { cardAspect?: CardAspect; shopTypes?: unknown } | undefined;
              const aspectClass = getCardAspectClass(tokens?.cardAspect, normalizeShopTypes(tokens?.shopTypes));
              return (
                <ProductCard
                  key={p.id}
                  p={p}
                  locale={locale}
                  currency={tenant.currency}
                  index={i}
                  aspectClass={aspectClass}
                />
              );
            })}
          </div>
        )}
      </section>

      {/* Trust & Guarantees Ribbons */}
      <section className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="grid gap-4 sm:grid-cols-3">
          {trustBadges.map(({ key: k, icon }, i) => (
            <Reveal key={k} delay={i * 0.08}>
              <Tilt3D>
              <div className="flex items-start gap-4 rounded-2xl border border-neutral-200/80 bg-white/90 backdrop-blur-sm dark:border-white/15 dark:bg-zinc-950/90 p-6 shadow-2xs transition hover:border-neutral-300">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-neutral-50 dark:bg-zinc-900 text-neutral-900 dark:text-white border border-neutral-100 dark:border-white/10">
                  {icon}
                </div>
                <div>
                  <p className="font-heading text-sm font-bold text-slate-900 dark:text-white">
                    {t(`trust.${k}.title`)}
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-zinc-400">
                    {t(`trust.${k}.text`)}
                  </p>
                </div>
              </div>
              </Tilt3D>
            </Reveal>
          ))}
        </div>
      </section>
    </div>
  );
}
