import { notFound } from "next/navigation";
import { Suspense } from "react";
import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { getTenant } from "@/lib/tenant";
import { getCategories, listProducts } from "@/lib/shop/data";
import { ProductCard } from "@/components/shop/ProductCard";
import { CatalogFilters } from "@/components/shop/CatalogFilters";
import { getCardAspectClass, normalizeShopTypes, type CardAspect } from "@/lib/shop-types";

const PAGE = 12;
const SORTS = ["new", "price_asc", "price_desc"] as const;

export async function generateMetadata({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ category?: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const sp = await searchParams;
  const t = await getTranslations("shop.products");
  const tenant = await getTenant();
  if (!tenant) return { title: t("title") };

  const catSlug = /^[a-z0-9-]{1,80}$/.test(sp.category ?? "") ? sp.category : undefined;
  if (catSlug) {
    const cats = await getCategories(tenant.id, locale, tenant.default_locale);
    const cat = cats.find((c) => c.slug === catSlug);
    if (cat) {
      const title = `${cat.name} · ${tenant.name}`;
      const description = `${cat.name} — ${t("title")} sur ${tenant.name}`;
      return {
        title,
        description,
        openGraph: {
          title,
          description,
          images: cat.image_url ? [cat.image_url] : undefined,
        },
        twitter: {
          card: cat.image_url ? "summary_large_image" : "summary",
          title,
          description,
          images: cat.image_url ? [cat.image_url] : undefined,
        },
      };
    }
  }

  return {
    title: `${t("title")} · ${tenant.name}`,
    openGraph: { title: `${t("title")} · ${tenant.name}` },
  };
}

export default async function ProductsPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ category?: string; q?: string; sort?: string; page?: string; minPrice?: string; maxPrice?: string; inStock?: string }>;
}) {
  const { locale } = await params;
  const sp = await searchParams;
  setRequestLocale(locale);
  const tenant = await getTenant();
  if (!tenant) notFound();
  const t = await getTranslations("shop.products");

  const category = /^[a-z0-9-]{1,80}$/.test(sp.category ?? "") ? sp.category : undefined;
  const q = (sp.q ?? "").trim().slice(0, 60);
  const sort = SORTS.find((s) => s === sp.sort) ?? "new";
  const page = Math.max(1, Math.min(500, Number(sp.page) || 1));
  const minPriceTND = sp.minPrice ? Math.max(0, Number(sp.minPrice)) : undefined;
  const maxPriceTND = sp.maxPrice ? Math.max(0, Number(sp.maxPrice)) : undefined;
  const inStock = sp.inStock === "1";

  const [cats, { items, total }] = await Promise.all([
    getCategories(tenant.id, locale, tenant.default_locale),
    listProducts({
      tenantId: tenant.id,
      locale,
      defaultLocale: tenant.default_locale,
      category,
      q,
      sort,
      limit: PAGE,
      offset: (page - 1) * PAGE,
      minPriceMillimes: minPriceTND != null ? minPriceTND * 1000 : undefined,
      maxPriceMillimes: maxPriceTND != null ? maxPriceTND * 1000 : undefined,
      inStock: inStock || undefined,
    }),
  ]);

  const tops = cats.filter((c) => !c.parent_id);
  const pages = Math.max(1, Math.ceil(total / PAGE));

  const href = (o: { category?: string; sort?: string; page?: number }) => {
    const u = new URLSearchParams();
    const c = "category" in o ? o.category : category;
    const s = "sort" in o ? o.sort : sort;
    if (c) u.set("category", c);
    if (q) u.set("q", q);
    if (s && s !== "new") u.set("sort", s);
    if (o.page && o.page > 1) u.set("page", String(o.page));
    const str = u.toString();
    return `/products${str ? `?${str}` : ""}`;
  };

  return (
    <main className="mx-auto max-w-6xl px-4 sm:px-6 py-10 space-y-8 animate-fade-in">
      {/* Chic Header Title & Subtitle */}
      <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-4 border-b border-slate-200/80 pb-6">
        <div>
          <span className="text-xs font-bold uppercase tracking-widest text-primary">
            Catalogue exclusif
          </span>
          <h1 className="font-heading text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 mt-1">
            {t("title")}
          </h1>
        </div>

        {/* Search Bar */}
        <form className="relative flex items-center w-full max-w-md" action="">
          {category && <input type="hidden" name="category" value={category} />}
          <div className="relative w-full">
            <span className="absolute inset-y-0 left-3.5 flex items-center text-neutral-400 pointer-events-none">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                <circle cx="11" cy="11" r="8" />
                <line x1="21" y1="21" x2="16.65" y2="16.65" />
              </svg>
            </span>
            <input
              name="q"
              defaultValue={q}
              placeholder={t("searchPlaceholder")}
              className="w-full rounded-2xl border border-slate-200/90 bg-white pl-10 pr-24 py-2.5 text-xs sm:text-sm text-slate-800 shadow-2xs transition-all focus:border-slate-900 focus:outline-none"
            />
            <button
              type="submit"
              className="absolute right-1.5 top-1.5 bottom-1.5 rounded-xl bg-slate-900 px-4 text-xs font-semibold text-white shadow-xs transition hover:bg-slate-800 active:scale-95"
            >
              {t("search")}
            </button>
          </div>
        </form>
      </div>

      {/* Category Pills & Sorting Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        {/* Categories Pills */}
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href={href({ category: undefined })}
            className={`rounded-full px-4 py-2 text-xs font-semibold transition-all shadow-2xs ${
              !category
                ? "bg-slate-900 text-white shadow-xs font-bold scale-[1.02]"
                : "bg-white border border-slate-200 text-slate-700 hover:border-slate-300 hover:bg-slate-50"
            }`}
          >
            {t("all")}
          </Link>
          {tops.map((c) => {
            const active = category === c.slug;
            return (
              <Link
                key={c.id}
                href={href({ category: c.slug })}
                className={`rounded-full px-4 py-2 text-xs font-semibold transition-all shadow-2xs ${
                  active
                    ? "bg-slate-900 text-white shadow-xs font-bold scale-[1.02]"
                    : "bg-white border border-slate-200 text-slate-700 hover:border-slate-300 hover:bg-slate-50"
                }`}
              >
                {c.name}
              </Link>
            );
          })}
        </div>

        {/* Sort Controls */}
        <div className="flex items-center gap-2 self-start md:self-auto">
          <Suspense fallback={<div className="h-9 w-24 animate-pulse rounded-xl bg-slate-100" />}>
            <CatalogFilters
              initialMin={sp.minPrice}
              initialMax={sp.maxPrice}
              initialInStock={inStock}
            />
          </Suspense>
          <div className="flex items-center gap-1 text-xs font-semibold text-slate-500 bg-slate-50/80 p-1 rounded-xl border border-slate-200/60">
            <span className="px-2 text-[11px] uppercase tracking-wider text-slate-400">Trier:</span>
            {SORTS.map((s) => {
              const isCurrent = s === sort;
              return (
                <Link
                  key={s}
                  href={href({ sort: s })}
                  className={`rounded-lg px-2.5 py-1.5 transition-all ${
                    isCurrent
                      ? "bg-white text-slate-900 shadow-2xs font-bold"
                      : "text-slate-500 hover:text-slate-800"
                  }`}
                >
                  {t(`sort.${s}`)}
                </Link>
              );
            })}
          </div>
        </div>
      </div>

      {/* Results Count */}
      <div className="flex items-center justify-between text-xs font-medium text-slate-500 pt-1">
        <span>{t("results", { count: total })}</span>
        {q && (
          <span className="text-slate-400">
            Résultats pour &laquo; <strong className="text-slate-700">{q}</strong> &raquo;
          </span>
        )}
      </div>

      {/* Products Grid */}
      {items.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-3xl border border-dashed border-slate-300 bg-slate-50/50 py-24 text-center px-4">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-white shadow-xs text-neutral-800 border border-neutral-100 mb-4">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.3">
              <path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z" />
              <path d="M3 6h18" />
              <path d="M16 10a4 4 0 0 1-8 0" />
            </svg>
          </div>
          <p className="font-heading text-base font-bold text-slate-800">{t("empty")}</p>
          <p className="text-xs text-slate-400 mt-1 max-w-sm">
            Aucun article ne correspond à votre recherche actuelle. Essayez d&apos;autres filtres ou parcourez toute la collection.
          </p>
          {(q || category) && (
            <Link
              href="/products"
              className="mt-5 rounded-xl bg-slate-900 px-5 py-2.5 text-xs font-semibold text-white shadow-xs transition hover:bg-slate-800 active:scale-95"
            >
              Réinitialiser les filtres
            </Link>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-4 sm:gap-6 md:grid-cols-3 lg:grid-cols-4">
          {items.map((p, i) => {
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

      {/* Pagination */}
      {pages > 1 && (
        <nav className="mt-12 flex items-center justify-center gap-3 text-xs font-semibold">
          {page > 1 && (
            <Link
              href={href({ page: page - 1 })}
              className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-slate-700 shadow-2xs transition hover:bg-slate-50"
            >
              ← {t("previous")}
            </Link>
          )}
          <span className="rounded-xl bg-slate-100 px-4 py-2 text-slate-600">
            Page {page} sur {pages}
          </span>
          {page < pages && (
            <Link
              href={href({ page: page + 1 })}
              className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-slate-700 shadow-2xs transition hover:bg-slate-50"
            >
              {t("next")} →
            </Link>
          )}
        </nav>
      )}
    </main>
  );
}
