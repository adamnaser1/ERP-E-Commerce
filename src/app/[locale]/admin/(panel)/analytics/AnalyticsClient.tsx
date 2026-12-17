"use client";
import React, { useState, useTransition } from "react";
import { useLocale } from "next-intl";
import { formatMillimes } from "@/lib/money";
import type { AnalyticsData, DateRangePreset } from "@/lib/analytics/types";
import { getAnalyticsAction } from "./actions";
import { EngagementAnalyticsSection } from "@/components/admin/EngagementAnalyticsSection";
import { DonutPieChart } from "@/components/admin/DonutPieChart";

interface Props {
  initialData: AnalyticsData;
  tenantId: string;
}

export function AnalyticsClient({ initialData, tenantId: _tenantId }: Props) {
  const locale = useLocale();
  const isAr = locale === "ar";
  const isEn = locale === "en";
  const [data, setData] = useState<AnalyticsData>(initialData);
  const [preset, setPreset] = useState<DateRangePreset>("30d");
  const [isPending, startTransition] = useTransition();

  const { overview, traffic, products, insights } = data;

  const handlePresetChange = (newPreset: DateRangePreset) => {
    setPreset(newPreset);
    startTransition(async () => {
      const res = await getAnalyticsAction(newPreset);
      if (res.ok) {
        setData(res.data);
      }
    });
  };

  const handleExportCSV = () => {
    const rows = [
      ["Date", "Visiteurs", "Pages Vues", "Commandes", "Chiffre d'Affaires (TND)"],
      ...traffic.time_series.map((t) => [
        t.date,
        t.visitors.toString(),
        t.pageviews.toString(),
        t.orders.toString(),
        (t.revenue_millimes / 1000).toFixed(3),
      ]),
    ];
    const csvContent =
      "data:text/csv;charset=utf-8," + rows.map((e) => e.join(";")).join("\n");
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `analytics_traffic_${preset}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Find max value in time series for chart scaling
  const maxVisitors = Math.max(
    ...traffic.time_series.map((t) => t.visitors),
    10
  );
  const maxRevenue = Math.max(
    ...traffic.time_series.map((t) => t.revenue_millimes / 1000),
    100
  );

  return (
    <div className="space-y-8 animate-fade-in pb-12">
      {/* Top Header & Range Filters */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 border-b border-slate-200/80 pb-5">
        <div>
          <div className="flex items-center gap-2">
            <span className="flex size-7 items-center justify-center rounded-lg bg-primary/10 text-primary text-base">
              📈
            </span>
            <h1 className="font-heading text-2xl sm:text-3xl font-extrabold text-slate-900">
              Analyses & Trafic Visiteurs
            </h1>
          </div>
          <p className="text-xs sm:text-sm text-slate-500 mt-1">
            Suivi en temps réel des visites, du comportement d'achat et des opportunités d'amélioration de votre boutique.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Preset Buttons */}
          <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 shadow-2xs">
            {(
              [
                { id: "today", label: "Aujourd'hui" },
                { id: "7d", label: "7 jours" },
                { id: "30d", label: "30 jours" },
                { id: "month", label: "Ce mois" },
                { id: "year", label: "Année" },
              ] as const
            ).map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => handlePresetChange(p.id)}
                disabled={isPending}
                className={`rounded-lg px-3 py-1.5 text-xs font-bold transition-all ${
                  preset === p.id
                    ? "bg-slate-900 text-white shadow-xs"
                    : "text-slate-600 hover:text-slate-950 hover:bg-slate-50"
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          {/* Export CSV Button */}
          <button
            type="button"
            onClick={handleExportCSV}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-bold text-slate-700 shadow-2xs hover:bg-slate-50 transition"
          >
            <span>📥</span>
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {/* 1. PRIMARY METRICS KPI GRID */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Revenue */}
        <div className="rounded-2xl border border-slate-200/90 bg-white p-4 sm:p-5 shadow-2xs relative overflow-hidden">
          <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-slate-500">
            <span>Chiffre d'Affaires</span>
            <span className="text-base">💰</span>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-heading text-2xl sm:text-3xl font-extrabold text-slate-950">
              {formatMillimes(overview.revenue_millimes)}
            </span>
          </div>
          <div className="mt-2 flex items-center gap-1.5 text-xs font-bold">
            {overview.delta_revenue_pct >= 0 ? (
              <span className="text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md inline-flex items-center gap-1">
                <span>▲</span>
                <span>+{overview.delta_revenue_pct}%</span>
              </span>
            ) : (
              <span className="text-rose-700 bg-rose-50 px-2 py-0.5 rounded-md inline-flex items-center gap-1">
                <span>▼</span>
                <span>{overview.delta_revenue_pct}%</span>
              </span>
            )}
            <span className="text-slate-400 font-normal">vs période précédente</span>
          </div>
        </div>

        {/* Unique Visitors */}
        <div className="rounded-2xl border border-slate-200/90 bg-white p-4 sm:p-5 shadow-2xs">
          <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-slate-500">
            <span>Visiteurs Uniques</span>
            <span className="text-base">👥</span>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-heading text-2xl sm:text-3xl font-extrabold text-slate-950">
              {overview.visitors.toLocaleString()}
            </span>
            <span className="text-xs text-slate-400 font-medium">visiteurs</span>
          </div>
          <div className="mt-2 flex items-center gap-1.5 text-xs font-bold">
            {overview.delta_visitors_pct >= 0 ? (
              <span className="text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md inline-flex items-center gap-1">
                <span>▲</span>
                <span>+{overview.delta_visitors_pct}%</span>
              </span>
            ) : (
              <span className="text-rose-700 bg-rose-50 px-2 py-0.5 rounded-md inline-flex items-center gap-1">
                <span>▼</span>
                <span>{overview.delta_visitors_pct}%</span>
              </span>
            )}
            <span className="text-slate-400 font-normal">
              {overview.pageviews} pages vues
            </span>
          </div>
        </div>

        {/* Orders & Conversion Rate */}
        <div className="rounded-2xl border border-slate-200/90 bg-white p-4 sm:p-5 shadow-2xs">
          <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-slate-500">
            <span>Taux de Conversion</span>
            <span className="text-base">🎯</span>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-heading text-2xl sm:text-3xl font-extrabold text-slate-950">
              {overview.conversion_rate}%
            </span>
            <span className="text-xs text-slate-400 font-medium">
              ({overview.orders_count} cmd)
            </span>
          </div>
          <div className="mt-2 text-xs text-slate-500">
            <span>Panier moyen : </span>
            <strong className="text-slate-900 font-bold">
              {formatMillimes(overview.average_order_value)}
            </strong>
          </div>
        </div>

        {/* Cart Abandonment */}
        <div className="rounded-2xl border border-slate-200/90 bg-white p-4 sm:p-5 shadow-2xs">
          <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-slate-500">
            <span>Abandon de Panier</span>
            <span className="text-base">🛒</span>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-heading text-2xl sm:text-3xl font-extrabold text-amber-600">
              {overview.cart_abandonment_rate}%
            </span>
          </div>
          <div className="mt-2 text-xs text-slate-500">
            <span>Taux de retour : </span>
            <strong className="text-slate-900 font-bold">
              {overview.return_rate}%
            </strong>
          </div>
        </div>
      </div>

      {/* 2. SMART BUSINESS IMPROVEMENT INSIGHTS */}
      {insights.length > 0 && (
        <div className="rounded-2xl border border-indigo-200/80 bg-gradient-to-r from-indigo-50/70 via-white to-sky-50/50 p-5 shadow-sm space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="flex size-6 items-center justify-center rounded-lg bg-indigo-600 text-white text-xs font-bold">
                💡
              </span>
              <h2 className="font-bold text-sm text-slate-900 uppercase tracking-wider">
                Conseils & Opportunités d'Amélioration du Magasin
              </h2>
            </div>
            <span className="text-xs font-bold text-indigo-700 bg-indigo-100 px-2.5 py-0.5 rounded-full">
              Automatisé
            </span>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 pt-1">
            {insights.map((ins) => (
              <div
                key={ins.id}
                className="rounded-xl border border-slate-200/80 bg-white/95 p-3.5 shadow-2xs flex flex-col justify-between gap-2.5"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-xs text-slate-900">
                      {ins.title}
                    </span>
                    {ins.metric && (
                      <span className="shrink-0 text-[10px] font-extrabold bg-slate-100 text-slate-700 px-2 py-0.5 rounded-md">
                        {ins.metric}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
                    {ins.description}
                  </p>
                </div>
                {ins.actionLabel && ins.actionHref && (
                  <a
                    href={ins.actionHref}
                    className="self-start text-[11px] font-bold text-indigo-600 hover:text-indigo-900 transition underline"
                  >
                    {ins.actionLabel} →
                  </a>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 3. TIME SERIES VISUAL CHART: VISITORS & REVENUE */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-2xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <h2 className="font-bold text-base text-slate-900">
              Évolution des Visites & du Chiffre d'Affaires
            </h2>
            <p className="text-xs text-slate-500">
              Courbe d'affluence journalière comparée au volume de ventes généré.
            </p>
          </div>
          <div className="flex items-center gap-4 text-xs font-bold">
            <span className="inline-flex items-center gap-1.5 text-slate-700">
              <span className="size-2.5 rounded-full bg-slate-900" />
              <span>Visiteurs</span>
            </span>
            <span className="inline-flex items-center gap-1.5 text-primary">
              <span className="size-2.5 rounded-full bg-primary" />
              <span>Revenus (TND)</span>
            </span>
          </div>
        </div>

        {traffic.time_series.length > 0 ? (
          <div className="pt-4">
            {/* Visual SVG Chart */}
            <div className="h-56 w-full flex items-end gap-1.5 sm:gap-3 border-b border-slate-200 pb-2">
              {traffic.time_series.map((pt, i) => {
                const heightVis = Math.round((pt.visitors / maxVisitors) * 160);
                const heightRev = Math.round(
                  ((pt.revenue_millimes / 1000) / maxRevenue) * 160
                );
                return (
                  <div
                    key={pt.date || i}
                    className="group relative flex-1 flex flex-col items-center justify-end h-full cursor-pointer"
                  >
                    {/* Tooltip on hover */}
                    <div className="absolute bottom-full mb-2 hidden group-hover:flex flex-col items-center z-30 pointer-events-none">
                      <div className="rounded-xl bg-slate-950 text-white p-2.5 text-[11px] font-medium shadow-xl whitespace-nowrap space-y-1">
                        <p className="font-bold border-b border-white/20 pb-0.5">
                          {pt.label}
                        </p>
                        <p className="text-slate-300">
                          👥 Visiteurs : <strong>{pt.visitors}</strong> ({pt.pageviews} vues)
                        </p>
                        <p className="text-amber-300">
                          🛍️ Commandes : <strong>{pt.orders}</strong>
                        </p>
                        <p className="text-emerald-300 font-bold">
                          💰 CA : {formatMillimes(pt.revenue_millimes)}
                        </p>
                      </div>
                      <div className="size-2 bg-slate-950 rotate-45 -mt-1" />
                    </div>

                    <div className="w-full flex items-end justify-center gap-0.5 sm:gap-1 h-44">
                      {/* Visitors bar */}
                      <div
                        style={{ height: `${Math.max(4, heightVis)}px` }}
                        className="w-1/2 max-w-4 rounded-t-sm bg-slate-800/80 group-hover:bg-slate-950 transition-all"
                      />
                      {/* Revenue bar */}
                      <div
                        style={{ height: `${Math.max(4, heightRev)}px` }}
                        className="w-1/2 max-w-4 rounded-t-sm bg-primary/70 group-hover:bg-primary transition-all"
                      />
                    </div>

                    <span className="text-[10px] text-slate-400 mt-2 truncate max-w-full font-mono">
                      {pt.label.split(" ")[0]}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="py-12 text-center text-xs text-slate-400">
            Aucune donnée de trafic disponible pour cette période.
          </div>
        )}
      </div>

      {/* 4. MOST CONSULTED PRODUCTS & CONVERSION FUNNEL */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-2xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <h2 className="font-bold text-base text-slate-900">
              Produits les Plus Consultés & Entonnoir d'Achat
            </h2>
            <p className="text-xs text-slate-500">
              Mesurez l'intérêt de vos visiteurs, du clic initial jusqu'à la commande finalisée.
            </p>
          </div>
          <span className="text-xs font-semibold text-slate-500">
            Top {products.length} références
          </span>
        </div>

        {products.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200/80 text-slate-500 font-bold uppercase tracking-wider">
                  <th className="py-3 px-3">Produit</th>
                  <th className="py-3 px-3 text-center">Vues (Clics)</th>
                  <th className="py-3 px-3 text-center">Ajouts Panier</th>
                  <th className="py-3 px-3 text-center">Commandes</th>
                  <th className="py-3 px-3 text-center">Taux Conv.</th>
                  <th className="py-3 px-3 text-end">Chiffre d'Affaires</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-medium">
                {products.map((p) => (
                  <tr key={p.product_id} className="hover:bg-slate-50/80 transition">
                    <td className="py-3 px-3 flex items-center gap-3">
                      {p.image ? (
                        <img
                          src={p.image}
                          alt=""
                          className="size-10 rounded-lg object-cover border border-slate-200 shrink-0"
                        />
                      ) : (
                        <div className="size-10 rounded-lg bg-slate-100 flex items-center justify-center text-slate-400 font-bold shrink-0">
                          📦
                        </div>
                      )}
                      <div>
                        <span className="font-bold text-slate-900 block line-clamp-1">
                          {p.name}
                        </span>
                        <a
                          href={`/products/${p.slug}`}
                          target="_blank"
                          rel="noreferrer"
                          className="text-[10px] text-slate-400 hover:text-primary transition"
                        >
                          /{p.slug} ↗
                        </a>
                      </div>
                    </td>
                    <td className="py-3 px-3 text-center font-bold text-slate-800">
                      {p.views.toLocaleString()}
                    </td>
                    <td className="py-3 px-3 text-center text-slate-600">
                      {p.cart_adds.toLocaleString()}
                    </td>
                    <td className="py-3 px-3 text-center text-emerald-700 font-bold">
                      {p.orders}
                    </td>
                    <td className="py-3 px-3 text-center">
                      <span
                        className={`inline-block px-2 py-0.5 rounded-md font-bold text-[11px] ${
                          p.conversion_rate >= 5
                            ? "bg-emerald-100 text-emerald-800"
                            : p.conversion_rate >= 2
                            ? "bg-amber-100 text-amber-800"
                            : "bg-slate-100 text-slate-600"
                        }`}
                      >
                        {p.conversion_rate}%
                      </span>
                    </td>
                    <td className="py-3 px-3 text-end font-extrabold text-slate-900">
                      {formatMillimes(p.revenue_millimes)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="py-10 text-center text-xs text-slate-400">
            Aucune donnée de consultation de produit enregistrée.
          </div>
        )}
      </div>

      {/* 5. TRAFFIC & AUDIENCE DEMOGRAPHICS 4-GRID (Interactive Donut Pie Charts + Geography) */}
      <div className="grid gap-6 md:grid-cols-2">
        <DonutPieChart
          icon="📱"
          title={isAr ? "أجهزة الزوار" : isEn ? "Visitor Devices" : "Appareils des Visiteurs"}
          centerLabel={isAr ? "زيارات" : isEn ? "Visits" : "Visites"}
          emptyText={isAr ? "لا توجد بيانات" : isEn ? "No data" : "Aucune donnée"}
          slices={traffic.devices.map((d) => ({
            label:
              d.device === "mobile"
                ? isAr
                  ? "هاتف ذكي / Mobile"
                  : isEn
                    ? "Mobile"
                    : "Smartphone / Mobile"
                : d.device === "desktop"
                  ? isAr
                    ? "حاسوب / Desktop"
                    : isEn
                      ? "Desktop"
                      : "Ordinateur / Desktop"
                  : isAr
                    ? "لوحة رقمية"
                    : isEn
                      ? "Tablet"
                      : "Tablette",
            value: d.count,
            percentage: d.percentage,
            color:
              d.device === "mobile"
                ? "#0f172a"
                : d.device === "desktop"
                  ? "#4f46e5"
                  : "#f59e0b",
          }))}
        />

        <DonutPieChart
          icon="🌐"
          title={isAr ? "مصادر الزيارات" : isEn ? "Traffic Sources" : "Sources d'Acquisition"}
          centerLabel={isAr ? "مصادر" : isEn ? "Sources" : "Sources"}
          emptyText={isAr ? "لا توجد بيانات" : isEn ? "No data" : "Aucune donnée"}
          slices={traffic.sources.map((s, idx) => {
            const palette = ["#4f46e5", "#0ea5e9", "#10b981", "#f59e0b", "#ec4899", "#64748b"];
            return {
              label: s.source,
              value: s.count,
              percentage: s.percentage,
              color: palette[idx % palette.length],
            };
          })}
        />

        <DonutPieChart
          icon="👗"
          title={isAr ? "توزيع الحرفاء (الجنس / القسم)" : isEn ? "Audience Segments" : "Répartition Clientèle (Sexe / Rayon)"}
          centerLabel={isAr ? "تفاعل" : isEn ? "Interest" : "Intérêt"}
          emptyText={isAr ? "لا توجد بيانات" : isEn ? "No data" : "Aucune donnée"}
          slices={traffic.gender.map((g, idx) => {
            const lowerSeg = g.segment.toLowerCase();
            const color = lowerSeg.includes("femme")
              ? "#f43f5e"
              : lowerSeg.includes("homme")
                ? "#0284c7"
                : idx === 2
                  ? "#10b981"
                  : "#8b5cf6";
            return {
              label: g.segment,
              value: g.count,
              percentage: g.percentage,
              color,
            };
          })}
        />

        {/* Répartition Géographique (Gouvernorats Tunisiens) */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-bold text-sm text-slate-900 uppercase tracking-wider flex items-center gap-2">
              <span>📍</span>
              <span>Top Ventes par Gouvernorat (Tunisie)</span>
            </h3>
            <span className="text-[11px] text-slate-400">Commandes livrées</span>
          </div>

          <div className="space-y-2.5 pt-1">
            {traffic.governorates.length > 0 ? (
              traffic.governorates.map((gov, idx) => (
                <div
                  key={gov.governorate}
                  className="flex items-center justify-between text-xs py-1 border-b border-slate-100 last:border-0"
                >
                  <div className="flex items-center gap-2">
                    <span className="size-5 rounded-full bg-slate-100 flex items-center justify-center font-bold text-[10px] text-slate-600">
                      {idx + 1}
                    </span>
                    <span className="font-semibold text-slate-800">
                      {gov.governorate}
                    </span>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-slate-500 text-[11px]">
                      {gov.orders_count} cmd
                    </span>
                    <strong className="font-extrabold text-slate-950 font-mono">
                      {formatMillimes(gov.revenue_millimes)}
                    </strong>
                  </div>
                </div>
              ))
            ) : (
              <p className="text-xs text-slate-400 py-3 text-center">
                Aucune commande géolocalisée pour cette période.
              </p>
            )}
          </div>
        </div>
      </div>

      {/* 6. DEEP ENGAGEMENT, LOGIGRAMME, FAVORITES, CLICKS & CLIENT TIMING */}
      <EngagementAnalyticsSection engagement={data.engagement} />
    </div>
  );
}

