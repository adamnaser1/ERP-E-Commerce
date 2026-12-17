"use client";
import React from "react";
import { useLocale } from "next-intl";
import type { EngagementAnalytics } from "@/lib/analytics/types";

function formatDuration(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}m ${rem < 10 ? "0" : ""}${rem}s`;
}

export function EngagementAnalyticsSection({
  engagement,
}: {
  engagement: EngagementAnalytics;
}) {
  const locale = useLocale();
  const isAr = locale === "ar";
  const isEn = locale === "en";
  const L = {
    sectionTitle: isAr
      ? "التفاعل، المفضلة، التقييمات وتوقيت الحرفاء"
      : isEn
        ? "Engagement, Wishlists, Reviews & Client Timing"
        : "Engagement, Favoris, Avis & Timing Client",
    sectionSub: isAr
      ? "مخطط مسار العميل، ساعات الذروة، المنتجات الأكثر إعجاباً ونقراً، ومدة البقاء في الموقع."
      : isEn
        ? "Customer journey flowchart, peak hours, most liked/clicked products, and time spent on site."
        : "Logigramme du parcours client, heures d'affluence, produits les plus aimés/cliqués et temps passé sur le site.",
    avgTime: isAr ? "متوسط البقاء / الموقع" : isEn ? "Avg Time / Site" : "Temps Moyen / Site",
    avgTimeSub: isAr ? "متوسط المدة لكل جلسة زائر" : isEn ? "Average session duration" : "Durée moyenne par session visiteur",
    pagesSession: isAr ? "الصفحات / الجلسة" : isEn ? "Pages / Session" : "Pages / Session",
    pagesSessionSub: isAr ? "عمق التصفح المتوسط" : isEn ? "Average browsing depth" : "Profondeur moyenne de navigation",
    wishlists: isAr ? "المفضلة (Wishlist)" : isEn ? "Wishlists" : "Favoris (Wishlist)",
    inPeriod: isAr ? "خلال الفترة" : isEn ? "in period" : "sur la période",
    ratingReviews: isAr ? "التقييم والمراجعات" : isEn ? "Rating & Reviews" : "Note & Avis Vérifiés",
    verifiedReviews: isAr ? "مشتريات موثقة" : isEn ? "verified purchases" : "achats vérifiés",
    flowTitle: isAr ? "مخطط مسار العميل (Logigramme)" : isEn ? "Customer Journey Flowchart" : "Logigramme du Parcours Client (Tunnel d'Engagement)",
    globalConv: isAr ? "التحويل الإجمالي" : isEn ? "Global conversion" : "Conversion globale",
    hourlyTitle: isAr ? "توقيت الحرفاء: النشاط الساعي (00h – 23h)" : isEn ? "Client Timing: Hourly Activity (00h – 23h)" : "Timing des Clients : Activité Horaire (00h – 23h · Tunisie)",
    peakHour: isAr ? "ساعة الذروة:" : isEn ? "Peak hour:" : "Heure de pointe :",
    mostLiked: isAr ? "المنتجات الأكثر إعجاباً وتقييماً" : isEn ? "Most Liked & Rated Products" : "Produits les Plus Aimés & Notés",
    mostClicked: isAr ? "المنتجات الأكثر نقراً ومشاهدة" : isEn ? "Most Clicked & Viewed Products" : "Produits les Plus Cliqués & Consultés",
    topPages: isAr ? "أكثر الصفحات زيارةً ومتوسط البقاء" : isEn ? "Top Pages & Time Spent" : "Pages les Plus Visitées & Temps Moyen Passé",
  };
  const {
    avg_time_on_site_sec,
    avg_pages_per_session,
    total_wishlists,
    period_wishlists,
    total_reviews,
    avg_store_rating,
    verified_reviews_pct,
    hourly_activity,
    most_clicked_products,
    most_liked_products,
    top_pages,
    journey_flow,
  } = engagement;

  // Peak hour calculation
  const maxHourlyEvents = Math.max(...hourly_activity.map((h) => h.events), 1);
  const peakHour = hourly_activity.reduce(
    (best, cur) => (cur.events > best.events ? cur : best),
    hourly_activity[0] ?? { hour: 20, label: "20h", events: 0, visitors: 0, orders: 0 }
  );

  // Journey Flow Logigramme steps
  const flowSteps = [
    { id: "visitors", label: isAr ? "الزوار" : isEn ? "Visitors" : "Visiteurs", icon: "👥", count: journey_flow.visitors, color: "bg-slate-900 text-white" },
    { id: "clicks", label: isAr ? "نقرات المنتجات" : isEn ? "Product Clicks" : "Clics Produits", icon: "👆", count: journey_flow.product_clicks, color: "bg-indigo-600 text-white" },
    { id: "views", label: isAr ? "مشاهدات" : isEn ? "Product Views" : "Vues Fiches", icon: "👁️", count: journey_flow.product_views, color: "bg-blue-600 text-white" },
    { id: "likes", label: isAr ? "المفضلة" : isEn ? "Wishlists" : "Favoris (♡)", icon: "❤️", count: journey_flow.wishlists, color: "bg-rose-500 text-white" },
    { id: "carts", label: isAr ? "إضافة للسلة" : isEn ? "Add to Cart" : "Ajouts Panier", icon: "🛒", count: journey_flow.cart_adds, color: "bg-amber-500 text-white" },
    { id: "checkout", label: isAr ? "الدفع" : isEn ? "Checkout" : "Checkout", icon: "💳", count: journey_flow.checkout_starts, color: "bg-violet-600 text-white" },
    { id: "orders", label: isAr ? "الطلبات" : isEn ? "Orders" : "Commandes", icon: "✅", count: journey_flow.orders, color: "bg-emerald-600 text-white" },
  ];

  const maxClicked = Math.max(...most_clicked_products.map((p) => p.total_interactions), 1);
  const maxLiked = Math.max(...most_liked_products.map((p) => p.likes), 1);
  const maxPageSec = Math.max(...top_pages.map((p) => p.avg_duration_sec), 60);

  return (
    <div className="space-y-6 pt-4 border-t border-slate-200">
      {/* Section Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h2 className="font-heading text-xl sm:text-2xl font-extrabold text-slate-950 flex items-center gap-2">
            <span>🎯</span>
            <span>{L.sectionTitle}</span>
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">{L.sectionSub}</p>
        </div>
      </div>

      {/* 1. Engagement KPI Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl border border-slate-200/90 bg-white p-4 sm:p-5 shadow-2xs transition hover:-translate-y-0.5 hover:shadow-md">
          <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-slate-500">
            <span>{L.avgTime}</span>
            <span className="text-base">⏱️</span>
          </div>
          <div className="mt-2 font-heading text-2xl sm:text-3xl font-extrabold text-slate-950">
            {formatDuration(avg_time_on_site_sec)}
          </div>
          <p className="mt-1.5 text-[11px] font-medium text-slate-500">{L.avgTimeSub}</p>
        </div>

        <div className="rounded-2xl border border-slate-200/90 bg-white p-4 sm:p-5 shadow-2xs transition hover:-translate-y-0.5 hover:shadow-md">
          <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-slate-500">
            <span>{L.pagesSession}</span>
            <span className="text-base">📄</span>
          </div>
          <div className="mt-2 font-heading text-2xl sm:text-3xl font-extrabold text-slate-950">
            {avg_pages_per_session}
          </div>
          <p className="mt-1.5 text-[11px] font-medium text-slate-500">{L.pagesSessionSub}</p>
        </div>

        <div className="rounded-2xl border border-slate-200/90 bg-white p-4 sm:p-5 shadow-2xs transition hover:-translate-y-0.5 hover:shadow-md">
          <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-slate-500">
            <span>{L.wishlists}</span>
            <span className="text-base">❤️</span>
          </div>
          <div className="mt-2 font-heading text-2xl sm:text-3xl font-extrabold text-rose-600">
            {total_wishlists}
          </div>
          <p className="mt-1.5 text-[11px] font-semibold text-rose-600 bg-rose-50 inline-block px-2 py-0.5 rounded-md">
            +{period_wishlists} {L.inPeriod}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200/90 bg-white p-4 sm:p-5 shadow-2xs transition hover:-translate-y-0.5 hover:shadow-md">
          <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-slate-500">
            <span>{L.ratingReviews}</span>
            <span className="text-base">⭐</span>
          </div>
          <div className="mt-2 flex items-baseline gap-1.5">
            <span className="font-heading text-2xl sm:text-3xl font-extrabold text-amber-500">
              {avg_store_rating > 0 ? avg_store_rating.toFixed(1) : "—"}
            </span>
            <span className="text-xs font-bold text-slate-400">/ 5</span>
          </div>
          <p className="mt-1.5 text-[11px] font-medium text-slate-500">
            {total_reviews} ({verified_reviews_pct}% {L.verifiedReviews})
          </p>
        </div>
      </div>

      {/* 2. Customer Journey Logigramme (Flowchart) */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-2xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-bold text-sm text-slate-900 uppercase tracking-wider flex items-center gap-2">
              <span>🔀</span>
              <span>{L.flowTitle}</span>
            </h3>
          </div>
          <span className="rounded-full bg-slate-100 px-3 py-1 text-[11px] font-bold text-slate-700">
            {L.globalConv} :{" "}
            {journey_flow.visitors > 0
              ? ((journey_flow.orders / journey_flow.visitors) * 100).toFixed(1)
              : "0.0"}
            %
          </span>
        </div>

        <div className="overflow-x-auto pb-2">
          <div className="flex items-center gap-2 min-w-[760px] py-2">
            {flowSteps.map((step, idx) => {
              const prev = idx > 0 ? flowSteps[idx - 1] : null;
              const pctFromPrev =
                prev && prev.count > 0
                  ? Math.min(999, Math.round((step.count / prev.count) * 100))
                  : null;

              return (
                <React.Fragment key={step.id}>
                  {idx > 0 && (
                    <div className="flex flex-col items-center justify-center shrink-0 px-1">
                      <span className="text-[10px] font-bold text-slate-500 mb-0.5">
                        {pctFromPrev !== null ? `${pctFromPrev}%` : "→"}
                      </span>
                      <div className="flex items-center">
                        <div className="h-0.5 w-4 bg-slate-300" />
                        <span className="text-slate-400 text-xs leading-none">▶</span>
                      </div>
                    </div>
                  )}
                  <div className="flex-1 rounded-2xl border border-slate-200 bg-slate-50/70 p-3 text-center transition hover:shadow-md hover:bg-white">
                    <div
                      className={`mx-auto mb-2 flex size-9 items-center justify-center rounded-xl text-sm shadow-xs ${step.color}`}
                    >
                      {step.icon}
                    </div>
                    <div className="font-heading text-lg font-extrabold text-slate-950">
                      {step.count}
                    </div>
                    <div className="text-[11px] font-semibold text-slate-600 truncate">
                      {step.label}
                    </div>
                  </div>
                </React.Fragment>
              );
            })}
          </div>
        </div>
      </div>

      {/* 3. 24h Client Timing & Peak Activity Chart */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-2xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-bold text-sm text-slate-900 uppercase tracking-wider flex items-center gap-2">
              <span>🕒</span>
              <span>{L.hourlyTitle}</span>
            </h3>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-xl bg-amber-50 border border-amber-200 px-3 py-1 text-xs font-bold text-amber-800">
            <span>🔥 {L.peakHour}</span>
            <span>{peakHour.label} ({peakHour.events} interactions)</span>
          </span>
        </div>

        <div className="grid grid-cols-12 sm:grid-cols-24 gap-1.5 items-end h-40 pt-4">
          {hourly_activity.map((h) => {
            const heightPct = Math.max(6, Math.round((h.events / maxHourlyEvents) * 100));
            const isPeak = h.hour === peakHour.hour && h.events > 0;
            return (
              <div
                key={h.hour}
                className="group relative flex flex-col items-center justify-end h-full"
                title={`${h.label} : ${h.visitors} visiteur(s), ${h.events} actions, ${h.orders} cmd`}
              >
                {/* Hover Tooltip */}
                <div className="pointer-events-none absolute -top-11 z-20 hidden group-hover:flex flex-col items-center whitespace-nowrap rounded-lg bg-slate-900 px-2 py-1 text-[10px] font-semibold text-white shadow-lg">
                  <span>{h.label} · {h.events} actions</span>
                  <span className="text-emerald-300">{h.orders} cmd</span>
                </div>

                <div
                  className={`w-full rounded-t-md transition-all duration-300 ${
                    isPeak
                      ? "bg-amber-500 shadow-xs"
                      : h.orders > 0
                        ? "bg-emerald-500 hover:bg-emerald-600"
                        : "bg-slate-800/80 hover:bg-slate-950"
                  }`}
                  style={{ height: `${heightPct}%` }}
                />
                <span className="mt-1.5 text-[9px] font-bold text-slate-400">
                  {h.hour % 3 === 0 ? h.label : ""}
                </span>
              </div>
            );
          })}
        </div>
        <div className="flex items-center gap-4 text-[11px] text-slate-500 pt-1">
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2.5 rounded-xs bg-amber-500" /> Heure de pointe
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2.5 rounded-xs bg-emerald-500" /> Heures avec commandes
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2.5 rounded-xs bg-slate-800/80" /> Trafic navigation
          </span>
        </div>
      </div>

      {/* 4. Most Liked & Most Clicked Products */}
      <div className="grid gap-6 lg:grid-cols-2">
        {/* Most Liked / Wishlisted Products */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-bold text-sm text-slate-900 uppercase tracking-wider flex items-center gap-2">
              <span>❤️</span>
              <span>{L.mostLiked}</span>
            </h3>
            <span className="text-[11px] text-slate-400">Favoris & Avis</span>
          </div>

          {most_liked_products.length === 0 ? (
            <p className="text-xs text-slate-400 py-6 text-center">
              Aucun favori ou avis enregistré pour le moment.
            </p>
          ) : (
            <div className="space-y-3">
              {most_liked_products.map((p) => {
                const barPct = Math.max(8, Math.round((p.likes / maxLiked) * 100));
                return (
                  <div key={p.product_id} className="space-y-1.5">
                    <div className="flex items-center justify-between gap-3 text-xs">
                      <div className="flex items-center gap-2.5 min-w-0">
                        {p.image ? (
                          <img
                            src={p.image}
                            alt=""
                            className="size-8 rounded-lg object-cover border border-slate-200 shrink-0"
                          />
                        ) : (
                          <div className="size-8 rounded-lg bg-slate-100 shrink-0" />
                        )}
                        <span className="font-semibold text-slate-800 truncate">{p.name}</span>
                      </div>
                      <div className="flex items-center gap-2.5 shrink-0">
                        {p.reviews_count > 0 && (
                          <span className="rounded-md bg-amber-50 px-2 py-0.5 text-[11px] font-bold text-amber-700">
                            ★ {Number(p.avg_rating).toFixed(1)} ({p.reviews_count})
                          </span>
                        )}
                        <span className="font-extrabold text-rose-600">{p.likes} ♥</span>
                      </div>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-rose-500 transition-all duration-500"
                        style={{ width: `${barPct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Most Clicked Products */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-bold text-sm text-slate-900 uppercase tracking-wider flex items-center gap-2">
              <span>👆</span>
              <span>{L.mostClicked}</span>
            </h3>
            <span className="text-[11px] text-slate-400">Clics · Vues · Panier</span>
          </div>

          {most_clicked_products.length === 0 ? (
            <p className="text-xs text-slate-400 py-6 text-center">
              Pas encore assez de clics produits sur cette période.
            </p>
          ) : (
            <div className="space-y-3">
              {most_clicked_products.map((p) => {
                const barPct = Math.max(
                  8,
                  Math.round((p.total_interactions / maxClicked) * 100)
                );
                return (
                  <div key={p.product_id} className="space-y-1.5">
                    <div className="flex items-center justify-between gap-3 text-xs">
                      <div className="flex items-center gap-2.5 min-w-0">
                        {p.image ? (
                          <img
                            src={p.image}
                            alt=""
                            className="size-8 rounded-lg object-cover border border-slate-200 shrink-0"
                          />
                        ) : (
                          <div className="size-8 rounded-lg bg-slate-100 shrink-0" />
                        )}
                        <span className="font-semibold text-slate-800 truncate">{p.name}</span>
                      </div>
                      <div className="flex items-center gap-2 shrink-0 text-[11px]">
                        <span className="font-bold text-indigo-700">{p.clicks} clics</span>
                        <span className="text-slate-400">·</span>
                        <span className="font-semibold text-slate-700">{p.views} vues</span>
                        <span className="text-slate-400">·</span>
                        <span className="font-bold text-emerald-700">{p.cart_adds} 🛒</span>
                      </div>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-indigo-600 transition-all duration-500"
                        style={{ width: `${barPct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* 5. Top Pages & Time Spent per Page */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="font-bold text-sm text-slate-900 uppercase tracking-wider flex items-center gap-2">
            <span>⏱️</span>
            <span>{L.topPages}</span>
          </h3>
          <span className="text-[11px] text-slate-400">Durée moyenne d'attention</span>
        </div>

        {top_pages.length === 0 ? (
          <p className="text-xs text-slate-400 py-4 text-center">
            Aucune donnée de navigation pour cette période.
          </p>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {top_pages.map((pg) => {
              const pct = Math.max(10, Math.round((pg.avg_duration_sec / maxPageSec) * 100));
              return (
                <div
                  key={pg.path}
                  className="rounded-xl border border-slate-100 bg-slate-50/70 p-3 space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-mono font-semibold text-slate-800 truncate" dir="ltr">
                      {pg.path}
                    </span>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-slate-500">{pg.views} vues</span>
                      <span className="rounded-md bg-slate-900 px-2 py-0.5 text-[11px] font-bold text-white">
                        {formatDuration(pg.avg_duration_sec)}
                      </span>
                    </div>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-slate-200 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-slate-800 transition-all duration-500"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

