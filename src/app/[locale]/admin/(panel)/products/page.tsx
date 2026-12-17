import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { requireAdmin } from "@/lib/admin/session";
import { pickLocalized } from "@/lib/content";
import { formatMillimes } from "@/lib/money";
import { ProductsListClient, type ProductListItem } from "./ProductsListClient";

type Row = {
  id: string;
  slug: string;
  name: unknown;
  status: "draft" | "active" | "archived";
  images: string[];
  product_variants: { price_millimes: number; stock: number; avg_cost_millimes?: number }[];
};

export default async function ProductsPage({
  searchParams,
}: {
  searchParams: Promise<{ archived?: string }>;
}) {
  const sp = await searchParams;
  const showArchived = sp.archived === "1";
  const { supabase, tenant, locale } = await requireAdmin(["owner", "admin", "staff"]);
  const t = await getTranslations("admin.products");
  const tf = await getTranslations("admin.form");
  const tc = await getTranslations("admin.common");

  let query = supabase
    .from("products")
    .select("id, slug, name, status, images, product_variants(price_millimes, stock, avg_cost_millimes)")
    .eq("tenant_id", tenant.id)
    .order("created_at", { ascending: false })
    .limit(200);

  if (!showArchived) {
    query = query.neq("status", "archived");
  }

  const { data } = await query;

  const products = (data ?? []) as Row[];

  const totalCount = products.length;
  const activeCount = products.filter((p) => p.status === "active").length;
  const totalStock = products.reduce(
    (acc, p) => acc + p.product_variants.reduce((s, v) => s + (v.stock || 0), 0),
    0
  );
  const totalValueMillimes = products.reduce(
    (acc, p) =>
      acc +
      p.product_variants.reduce(
        (s, v) => s + (v.price_millimes || 0) * (v.stock || 0),
        0
      ),
    0
  );

  const items: ProductListItem[] = products.map((p) => {
    const prices = p.product_variants.map((v) => v.price_millimes);
    const stock = p.product_variants.reduce((s, v) => s + (v.stock || 0), 0);
    const minPrice = prices.length ? Math.min(...prices) : null;
    const maxPrice = prices.length ? Math.max(...prices) : null;
    const avgCosts = p.product_variants.map((v) => v.avg_cost_millimes || 0).filter((c) => c > 0);
    const avgCost = avgCosts.length ? Math.round(avgCosts.reduce((a, b) => a + b, 0) / avgCosts.length) : 0;
    const margin = minPrice !== null && avgCost > 0 ? minPrice - avgCost : null;
    const marginPct =
      minPrice !== null && minPrice > 0 && margin !== null
        ? Math.round((margin / minPrice) * 100)
        : null;

    return {
      id: p.id,
      slug: p.slug,
      name: pickLocalized(p.name, locale, tenant.default_locale),
      status: p.status,
      statusLabel: t(`status.${p.status}`),
      image: p.images?.[0] ?? null,
      variantsCount: p.product_variants.length,
      stock,
      minPrice,
      maxPrice,
      avgCost,
      marginPct,
    };
  });

  const isAr = locale === "ar";
  const isEn = locale === "en";

  return (
    <div className="flex flex-col gap-8 animate-fade-in">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
            {isAr ? "إدارة الكتالوج" : isEn ? "Catalog Management" : "Gestion du Catalogue"}
          </span>
          <h1 className="font-heading text-3xl font-bold tracking-tight text-slate-900 mt-0.5">
            {t("title")}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            href="/admin/products/stock-alerts"
            className="rounded-xl border border-amber-200 bg-amber-50/70 px-4 py-2.5 text-xs font-bold text-amber-800 hover:bg-amber-100 transition"
          >
            🔔 {isAr ? "تنبيهات المخزون" : isEn ? "Stock Alerts" : "Alertes stock"}
          </Link>
          <Link
            href={showArchived ? "/admin/products" : "/admin/products?archived=1"}
            className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-bold text-slate-600 hover:bg-slate-50 transition"
          >
            {showArchived
              ? isAr
                ? "إخفاء المؤرشفة"
                : isEn
                  ? "Hide Archived"
                  : "Masquer archivés"
              : isAr
                ? "عرض المؤرشفة"
                : isEn
                  ? "Show Archived"
                  : "Voir archivés"}
          </Link>
          <Link
            href="/admin/products/new"
            className="group inline-flex items-center gap-2 rounded-xl bg-slate-900 px-5 py-2.5 text-xs font-bold text-white shadow-sm transition-all hover:bg-slate-800 hover:shadow-md hover:-translate-y-0.5 active:scale-95"
          >
            <span className="text-base transition-transform group-hover:scale-125">+</span>
            <span>{t("new")}</span>
          </Link>
        </div>
      </div>

      {/* KPI Stats Ribbon */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-2xs">
          <span className="text-xs font-semibold text-slate-500">
            {isAr ? "إجمالي المنتجات" : isEn ? "Total SKUs" : "Total Références"}
          </span>
          <p className="mt-2 font-heading text-2xl font-bold text-slate-900">{totalCount}</p>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-2xs">
          <span className="text-xs font-semibold text-emerald-600">
            {isAr ? "منتجات نشطة" : isEn ? "Active Products" : "Produits Actifs"}
          </span>
          <p className="mt-2 font-heading text-2xl font-bold text-slate-900">{activeCount}</p>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-2xs">
          <span className="text-xs font-semibold text-slate-500">
            {isAr ? "الكمية في المخزون" : isEn ? "Stock Units" : "Unités en Stock"}
          </span>
          <p className="mt-2 font-heading text-2xl font-bold text-slate-900">{totalStock}</p>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-2xs">
          <span className="text-xs font-semibold text-slate-500">
            {isAr ? "قيمة المخزون" : isEn ? "Stock Value" : "Valeur Stock"}
          </span>
          <p className="mt-2 font-heading text-2xl font-bold text-slate-900">
            {formatMillimes(totalValueMillimes, locale, tenant.currency)}
          </p>
        </div>
      </div>

      <ProductsListClient
        items={items}
        currency={tenant.currency}
        labels={{
          availableItems: isAr ? "المنتجات المتوفرة" : isEn ? "Available Items" : "Articles disponibles",
          empty: t("empty"),
          newBtn: t("new"),
          stock: t("stock"),
          edit: tc("edit"),
          delete: tc("delete"),
          confirmDelete: tf("confirmDelete"),
        }}
      />
    </div>
  );
}
