"use client";
import React, { useState } from "react";
import { Link } from "@/i18n/navigation";
import { useTranslations } from "next-intl";
import { formatMillimes } from "@/lib/money";
import type { AnalyticsOverview, ProductFunnelItem, TimeSeriesPoint } from "@/lib/analytics/types";

interface Props {
  tenant: { id: string; name: string; currency: string };
  overview: AnalyticsOverview;
  topProducts: ProductFunnelItem[];
  timeSeries: TimeSeriesPoint[];
  recentOrders: Array<{
    id: string;
    orderNumber: number;
    totalMillimes: number;
    status: string;
    createdAt: string;
    customerName: string;
    city: string;
  }>;
  lowStockVariants: Array<{
    id: string;
    sku: string;
    label: string;
    stock: number;
    productId: string;
    productName: string;
  }>;
  expiringProducts?: Array<{
    id: string;
    name: string;
    expiresAt: string;
    daysLeft: number;
  }>;
  totalProductsCount: number;
  pendingOrdersCount: number;
}

export function DashboardClient({
  tenant,
  overview,
  topProducts,
  timeSeries,
  recentOrders,
  lowStockVariants,
  expiringProducts = [],
  totalProductsCount,
  pendingOrdersCount,
}: Props) {
  const t = useTranslations("admin.dashboard");
  const [activeTab, setActiveTab] = useState<"revenue" | "visitors">("revenue");
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const maxRevenue = Math.max(...timeSeries.map((d) => d.revenue_millimes), 10_000);
  const maxVisitors = Math.max(...timeSeries.map((d) => d.visitors), 10);

  const statusMeta: Record<string, { bg: string; dot: string; label: string }> = {
    pending: { bg: "bg-amber-50 text-amber-800 border-amber-200/80", dot: "bg-amber-500", label: "En attente" },
    confirmed: { bg: "bg-blue-50 text-blue-700 border-blue-200/80", dot: "bg-blue-500", label: "Confirmée" },
    shipped: { bg: "bg-purple-50 text-purple-700 border-purple-200/80", dot: "bg-purple-500", label: "Expédiée" },
    delivered: { bg: "bg-emerald-50 text-emerald-700 border-emerald-200/80", dot: "bg-emerald-500", label: "Livrée" },
    paid: { bg: "bg-emerald-50 text-emerald-700 border-emerald-200/80", dot: "bg-emerald-500", label: "Payée" },
    processing: { bg: "bg-blue-50 text-blue-700 border-blue-200/80", dot: "bg-blue-500", label: "En cours" },
    cancelled: { bg: "bg-rose-50 text-rose-700 border-rose-200/80", dot: "bg-rose-500", label: "Annulée" },
    returned: { bg: "bg-slate-100 text-slate-700 border-slate-200", dot: "bg-slate-500", label: "Retournée" },
  };

  // Compute SVG area chart coordinates
  const chartW = 620;
  const chartH = 170;
  const padX = 24;
  const padY = 18;
  const points = timeSeries.map((d, idx) => {
    const val = activeTab === "revenue" ? d.revenue_millimes : d.visitors;
    const max = activeTab === "revenue" ? maxRevenue : maxVisitors;
    const x =
      timeSeries.length <= 1
        ? chartW / 2
        : padX + (idx / (timeSeries.length - 1)) * (chartW - padX * 2);
    const y = chartH - padY - (val / max) * (chartH - padY * 2);
    return { x, y, val, d };
  });
  const linePath = points.map((p, i) => `${i === 0 ? "M" : "L"} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(" ");
  const areaPath =
    points.length > 0
      ? `${linePath} L ${points[points.length - 1].x.toFixed(1)} ${chartH - padY} L ${points[0].x.toFixed(1)} ${chartH - padY} Z`
      : "";

  return (
    <div className="flex flex-col gap-6 pb-12 animate-fade-in">
      {/* Clean Retail ERP Header */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-[#0F7C7C]/10 text-[#0F7C7C] border border-[#0F7C7C]/20">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9">
              <rect x="3" y="3" width="7" height="7" rx="1.5" />
              <rect x="14" y="3" width="7" height="7" rx="1.5" />
              <rect x="3" y="14" width="7" height="7" rx="1.5" />
              <rect x="14" y="14" width="7" height="7" rx="1.5" />
            </svg>
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-2xl font-heading font-extrabold tracking-tight text-slate-900 dark:text-white">
                {t("welcome")}
              </h1>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700 border border-emerald-200/80">
                <span className="size-1.5 rounded-full bg-emerald-500 animate-pulse" />
                {t("onlineShop")}
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">{t("subtitle")}</p>
          </div>
        </div>

        {/* Quick Action Pills */}
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/admin/products/new"
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F7C7C] px-4 py-2 text-xs font-bold text-white shadow-sm shadow-[#0F7C7C]/25 hover:bg-[#0d6b6b] transition"
          >
            <span>+</span>
            <span>{t("newProduct")}</span>
          </Link>

          <Link
            href="/admin/pos"
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#0F7C7C]/30 bg-white px-3.5 py-2 text-xs font-bold text-[#0F7C7C] hover:bg-[#0F7C7C]/5 transition"
          >
            <span>{t("posTerminal")}</span>
          </Link>

          <Link
            href="/admin/orders"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 transition"
          >
            <span>{t("viewOrders")}</span>
            {pendingOrdersCount > 0 && (
              <span className="rounded-full bg-amber-100 px-1.5 py-0.2 text-[10px] font-extrabold text-amber-800">
                {pendingOrdersCount}
              </span>
            )}
          </Link>

          <Link
            href="/admin/analytics"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 transition"
          >
            <span>{t("viewAnalytics")}</span>
          </Link>
        </div>
      </div>

      {/* KPI Stats Cards Grid (Animated Micro-interactions) */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {/* Total Revenue */}
        <div className="group relative overflow-hidden rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs hover:shadow-md hover:-translate-y-0.5 transition-all">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
              {t("revenue")}
            </span>
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 text-lg group-hover:scale-110 transition-transform">
              💰
            </div>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl sm:text-3xl font-heading font-extrabold text-slate-900 tracking-tight">
              {formatMillimes(overview.revenue_millimes)}
            </span>
          </div>
          <div className="mt-2 flex items-center justify-between text-xs text-slate-500">
            <span>Panier moyen : {formatMillimes(overview.average_order_value)}</span>
            <span className="font-semibold text-emerald-600">30j</span>
          </div>
        </div>

        {/* Visitors */}
        <div className="group relative overflow-hidden rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs hover:shadow-md hover:-translate-y-0.5 transition-all">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
              {t("visitors")}
            </span>
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-50 text-blue-600 text-lg group-hover:scale-110 transition-transform">
              👥
            </div>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl sm:text-3xl font-heading font-extrabold text-slate-900 tracking-tight">
              {overview.visitors.toLocaleString()}
            </span>
            <span className="text-xs text-slate-400">visites</span>
          </div>
          <div className="mt-2 flex items-center justify-between text-xs text-slate-500">
            <span>{overview.pageviews.toLocaleString()} pages vues</span>
            <span className="font-semibold text-blue-600">
              {overview.visitors > 0 ? (overview.pageviews / overview.visitors).toFixed(1) : "1.0"} p/v
            </span>
          </div>
        </div>

        {/* Orders & Conversion */}
        <div className="group relative overflow-hidden rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs hover:shadow-md hover:-translate-y-0.5 transition-all">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
              {t("orders")}
            </span>
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-purple-50 text-purple-600 text-lg group-hover:scale-110 transition-transform">
              🛍️
            </div>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl sm:text-3xl font-heading font-extrabold text-slate-900 tracking-tight">
              {overview.orders_count}
            </span>
            {pendingOrdersCount > 0 && (
              <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-800">
                {pendingOrdersCount} à traiter
              </span>
            )}
          </div>
          <div className="mt-2 flex items-center justify-between text-xs text-slate-500">
            <span>{t("conversionRate")}</span>
            <span className="font-bold text-purple-700">{overview.conversion_rate}%</span>
          </div>
        </div>

        {/* Catalog & Stock Status */}
        <div className="group relative overflow-hidden rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs hover:shadow-md hover:-translate-y-0.5 transition-all">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
              {t("products")}
            </span>
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-50 text-amber-600 text-lg group-hover:scale-110 transition-transform">
              🏷️
            </div>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl sm:text-3xl font-heading font-extrabold text-slate-900 tracking-tight">
              {totalProductsCount}
            </span>
            <span className="text-xs text-slate-400">articles</span>
          </div>
          <div className="mt-2 flex items-center justify-between text-xs text-slate-500">
            {lowStockVariants.length > 0 ? (
              <span className="font-semibold text-rose-600">
                ⚠️ {lowStockVariants.length} stock critique
              </span>
            ) : (
              <span className="text-emerald-600 font-medium">{t("allGood")}</span>
            )}
            <Link href="/admin/inventory" className="text-primary hover:underline font-semibold">
              Gérer →
            </Link>
          </div>
        </div>
      </div>

      {/* Middle Section: 7-Day Trend Chart & Top Viewed Products */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* 7-Day Trend Chart (2 columns) */}
        <div className="lg:col-span-2 rounded-3xl border border-slate-200/80 bg-white p-6 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between border-b border-slate-100 pb-4">
            <div>
              <h2 className="font-heading text-lg font-bold text-slate-900">{t("trend7d")}</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Suivi quotidien des encaissements et des visites sur le site
              </p>
            </div>

            <div className="flex items-center gap-1 rounded-xl bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => setActiveTab("revenue")}
                className={`rounded-lg px-3 py-1 text-xs font-bold transition ${
                  activeTab === "revenue"
                    ? "bg-white text-emerald-700 shadow-xs"
                    : "text-slate-600 hover:text-slate-950"
                }`}
              >
                Revenus (DT)
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("visitors")}
                className={`rounded-lg px-3 py-1 text-xs font-bold transition ${
                  activeTab === "visitors"
                    ? "bg-white text-blue-700 shadow-xs"
                    : "text-slate-600 hover:text-slate-950"
                }`}
              >
                Visiteurs
              </button>
            </div>
          </div>

          {/* Smooth SVG Area/Line Chart (Retail ERP Style) */}
          <div className="py-4 relative">
            {points.length > 0 ? (
              <div className="relative">
                {/* Floating Tooltip */}
                {hoverIdx !== null && points[hoverIdx] && (
                  <div
                    className="pointer-events-none absolute -top-2 z-20 -translate-x-1/2 rounded-xl border border-slate-200 bg-white px-3 py-1.5 shadow-lg dark:border-white/15 dark:bg-zinc-900"
                    style={{ left: `${(points[hoverIdx].x / chartW) * 100}%` }}
                  >
                    <p className="text-[10px] font-semibold text-slate-400 uppercase">
                      {new Date(points[hoverIdx].d.date).toLocaleDateString("fr", { weekday: "short", day: "2-digit", month: "short" })}
                    </p>
                    <p className="text-xs font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5 whitespace-nowrap">
                      <span className="size-2 rounded-full bg-[#0F7C7C]" />
                      {activeTab === "revenue"
                        ? formatMillimes(points[hoverIdx].d.revenue_millimes)
                        : `${points[hoverIdx].d.visitors} visiteurs`}
                    </p>
                  </div>
                )}

                <svg viewBox={`0 0 ${chartW} ${chartH}`} className="w-full h-48 overflow-visible">
                  <defs>
                    <linearGradient id="erpAreaGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor={activeTab === "revenue" ? "#0F7C7C" : "#2563EB"} stopOpacity="0.22" />
                      <stop offset="100%" stopColor={activeTab === "revenue" ? "#0F7C7C" : "#2563EB"} stopOpacity="0.01" />
                    </linearGradient>
                  </defs>

                  {/* Dashed gridlines */}
                  {[0.25, 0.5, 0.75, 1].map((g) => {
                    const gy = padY + (1 - g) * (chartH - padY * 2);
                    return (
                      <line
                        key={g}
                        x1={padX}
                        y1={gy}
                        x2={chartW - padX}
                        y2={gy}
                        stroke="currentColor"
                        className="text-slate-200 dark:text-white/10"
                        strokeDasharray="3 4"
                        strokeWidth="1"
                      />
                    );
                  })}

                  {/* Gradient Area */}
                  <path d={areaPath} fill="url(#erpAreaGrad)" />

                  {/* Line */}
                  <path
                    d={linePath}
                    fill="none"
                    stroke={activeTab === "revenue" ? "#0F7C7C" : "#2563EB"}
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />

                  {/* Interactive Data Points */}
                  {points.map((p, idx) => (
                    <g
                      key={idx}
                      onMouseEnter={() => setHoverIdx(idx)}
                      onMouseLeave={() => setHoverIdx(null)}
                      className="cursor-pointer"
                    >
                      <circle cx={p.x} cy={p.y} r="14" fill="transparent" />
                      <circle
                        cx={p.x}
                        cy={p.y}
                        r={hoverIdx === idx ? 5.5 : 3.5}
                        fill="#fff"
                        stroke={activeTab === "revenue" ? "#0F7C7C" : "#2563EB"}
                        strokeWidth="2.5"
                      />
                    </g>
                  ))}
                </svg>

                {/* X-Axis Day Labels */}
                <div className="flex justify-between px-4 pt-1">
                  {points.map((p, idx) => (
                    <span key={idx} className="text-[11px] font-semibold text-slate-400 uppercase">
                      {new Date(p.d.date).toLocaleDateString("fr", { weekday: "short" })}
                    </span>
                  ))}
                </div>
              </div>
            ) : (
              <div className="py-16 text-center text-xs text-slate-400">{t("noOrdersYet")}</div>
            )}
          </div>

          <div className="flex items-center justify-between border-t border-slate-100 pt-3 text-xs text-slate-500">
            <span>Période des 7 derniers jours</span>
            <Link href="/admin/analytics" className="font-semibold text-primary hover:underline">
              Voir rapport détaillé →
            </Link>
          </div>
        </div>

        {/* Top Products / Funnel (1 column) */}
        <div className="rounded-3xl border border-slate-200/80 bg-white p-6 shadow-xs flex flex-col justify-between">
          <div className="border-b border-slate-100 pb-3">
            <h2 className="font-heading text-lg font-bold text-slate-900">{t("topProducts")}</h2>
            <p className="text-xs text-slate-500 mt-0.5">Articles les plus demandés</p>
          </div>

          <div className="divide-y divide-slate-100 my-2">
            {topProducts.slice(0, 5).map((p, idx) => (
              <div key={p.product_id} className="py-2.5 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-100 text-xs font-bold text-slate-600">
                    {idx + 1}
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-slate-900 truncate">{p.name}</p>
                    <div className="flex items-center gap-2 text-[10px] text-slate-500">
                      <span>👁️ {p.views} {t("views")}</span>
                      <span>•</span>
                      <span>🛒 {p.cart_adds} {t("cartAdds")}</span>
                    </div>
                  </div>
                </div>

                <div className="text-end shrink-0">
                  <p className="text-xs font-bold text-slate-900">{formatMillimes(p.revenue_millimes)}</p>
                  <p className="text-[10px] font-semibold text-emerald-600">{p.orders} {t("unitsSold")}</p>
                </div>
              </div>
            ))}

            {topProducts.length === 0 && (
              <div className="py-8 text-center text-xs text-slate-400">
                {t("noOrdersYet")}
              </div>
            )}
          </div>

          <Link
            href="/admin/products"
            className="block text-center rounded-xl border border-slate-200 bg-slate-50/70 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100 transition"
          >
            Gérer le catalogue complet
          </Link>
        </div>
      </div>

      {/* Bottom Section: Recent Orders & Stock Alerts */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Recent Orders List */}
        <div className="rounded-3xl border border-slate-200/80 bg-white p-6 shadow-xs">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div>
              <h2 className="font-heading text-lg font-bold text-slate-900">{t("recentOrders")}</h2>
              <p className="text-xs text-slate-500 mt-0.5">Commandes récentes en ligne et en boutique</p>
            </div>
            <Link href="/admin/orders" className="text-xs font-bold text-primary hover:underline">
              {t("viewOrders")} →
            </Link>
          </div>

          <div className="divide-y divide-slate-100 mt-2">
            {recentOrders.map((ord) => (
              <Link
                key={ord.id}
                href={`/admin/orders/${ord.id}`}
                className="flex items-center justify-between py-3 hover:bg-slate-50/70 rounded-xl px-2 transition group"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-bold text-slate-900 group-hover:text-[#0F7C7C] transition">
                      #{ord.orderNumber}
                    </span>
                    {(() => {
                      const sm = statusMeta[ord.status] ?? {
                        bg: "bg-slate-100 text-slate-700 border-slate-200",
                        dot: "bg-slate-500",
                        label: ord.status,
                      };
                      return (
                        <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[10px] font-bold ${sm.bg}`}>
                          <span className={`size-1.5 rounded-full ${sm.dot}`} />
                          <span>{sm.label}</span>
                        </span>
                      );
                    })()}
                  </div>
                  <p className="text-xs text-slate-600 mt-0.5">
                    {ord.customerName} • <span className="text-slate-400">{ord.city || "Tunisie"}</span>
                  </p>
                </div>

                <div className="text-end">
                  <p className="font-heading text-xs font-bold text-slate-900">
                    {formatMillimes(ord.totalMillimes)}
                  </p>
                  <p className="text-[10px] text-slate-400">
                    {new Date(ord.createdAt).toLocaleDateString("fr", { day: "2-digit", month: "short" })}
                  </p>
                </div>
              </Link>
            ))}

            {recentOrders.length === 0 && (
              <div className="py-8 text-center text-xs text-slate-400">
                {t("noOrdersYet")}
              </div>
            )}
          </div>
        </div>

        {/* Low Stock Alerts & Quick Reorder */}
        <div className="rounded-3xl border border-slate-200/80 bg-white p-6 shadow-xs">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div>
              <h2 className="font-heading text-lg font-bold text-slate-900">{t("reorderSuggestion")}</h2>
              <p className="text-xs text-slate-500 mt-0.5">Variantes sous le seuil d'alerte (≤ 3 unités)</p>
            </div>
            <Link href="/admin/inventory" className="text-xs font-bold text-primary hover:underline">
              Inventaire complet →
            </Link>
          </div>

          <div className="divide-y divide-slate-100 mt-2">
            {lowStockVariants.map((v) => (
              <div key={v.id} className="flex items-center justify-between py-3">
                <div>
                  <p className="text-xs font-bold text-slate-900">{v.productName}</p>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Déclinaison : <span className="font-medium text-slate-700">{v.label}</span> •{" "}
                    <span className="font-mono text-[10px] text-slate-400">{v.sku}</span>
                  </p>
                </div>

                <div className="flex items-center gap-3">
                  <span
                    className={`rounded-full px-2.5 py-1 text-xs font-extrabold ${
                      v.stock === 0
                        ? "bg-rose-100 text-rose-800"
                        : "bg-amber-100 text-amber-800"
                    }`}
                  >
                    {v.stock} {t("unitsLeft")}
                  </span>

                  <Link
                    href={`/admin/products/${v.productId}`}
                    className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition"
                  >
                    Modifier
                  </Link>
                </div>
              </div>
            ))}

            {lowStockVariants.length === 0 && (
              <div className="py-10 flex flex-col items-center justify-center text-center">
                <span className="text-3xl">🎉</span>
                <p className="mt-2 text-xs font-bold text-emerald-700">{t("allGood")}</p>
                <p className="text-[11px] text-slate-500 mt-0.5">Aucune rupture de stock détectée</p>
              </div>
            )}
          </div>

          {expiringProducts.length > 0 && (
            <div className="mt-5 border-t border-slate-100 pt-4 space-y-2">
              <p className="text-xs font-bold uppercase tracking-wider text-amber-700 flex items-center gap-1.5">
                <span>⏳</span>
                <span>Dates d&apos;expiration proches (≤ 30 jours)</span>
              </p>
              <div className="divide-y divide-slate-100">
                {expiringProducts.map((ep) => (
                  <div key={ep.id} className="flex items-center justify-between py-2 text-xs">
                    <div>
                      <p className="font-bold text-slate-900">{ep.name}</p>
                      <p className="text-[11px] text-slate-500">Expire le {ep.expiresAt}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-extrabold ${
                          ep.daysLeft <= 0
                            ? "bg-rose-100 text-rose-800"
                            : "bg-amber-100 text-amber-800"
                        }`}
                      >
                        {ep.daysLeft <= 0 ? "Expiré" : `${ep.daysLeft}j restants`}
                      </span>
                      <Link
                        href={`/admin/products/${ep.id}`}
                        className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition"
                      >
                        Modifier
                      </Link>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
