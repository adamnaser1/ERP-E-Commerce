"use client";
import { useState } from "react";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { formatMillimes } from "@/lib/money";
import type { ProductCardData } from "@/lib/shop/types";
import { useWishlist } from "@/lib/shop/wishlist";
import { sendAnalyticsEvent } from "@/components/shop/AnalyticsTracker";
import { useQuickView } from "@/components/shop/ProductQuickView";
import { Reveal } from "./Reveal";
import { Tilt3D } from "./Tilt3D";

export function ProductCard({
  p,
  locale,
  currency,
  index = 0,
  memberDiscountPercent = 5,
  tenantId = "190d545e-3050-4d43-aa65-c6c7b9546919",
  aspectClass = "aspect-[4/5]",
}: {
  p: ProductCardData;
  locale: string;
  currency: string;
  index?: number;
  memberDiscountPercent?: number;
  tenantId?: string;
  aspectClass?: string;
}) {
  const t = useTranslations("shop.common");
  const { isWishlisted, toggleWishlist } = useWishlist();
  const { openQuickView } = useQuickView();
  const liked = isWishlisted(p.id);
  const allImages = p.images && p.images.length > 0 ? p.images : (p.image ? [p.image, ...(p.image2 ? [p.image2] : [])] : []);
  const [activeIdx, setActiveIdx] = useState(0);

  const discount = p.compareAt ? Math.round((1 - p.minPrice / p.compareAt) * 100) : 0;
  const currentImage = allImages[activeIdx] ?? p.image;

  return (
    <Reveal delay={Math.min(index, 7) * 0.05}>
      <Tilt3D>
        <div className="group relative flex flex-col overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs transition-all duration-300 hover:border-slate-300 hover:shadow-xl">
          {/* Main Link Wrapper for Image */}
          <Link
            href={`/products/${p.slug}`}
            onClick={() => {
              sendAnalyticsEvent({
                tenantId,
                eventType: "product_click",
                productId: p.id,
                path: `/products/${p.slug}`,
              });
            }}
            className={`relative ${aspectClass} w-full overflow-hidden bg-gradient-to-b from-slate-100 to-slate-50 block`}
          >
            {currentImage ? (
              <img
                key={currentImage}
                src={currentImage}
                alt={p.name}
                loading="lazy"
                decoding="async"
                className="absolute inset-0 size-full object-cover object-center transition-all duration-500 ease-out group-hover:scale-106 animate-fade-in"
              />
            ) : (
              <div className="absolute inset-0 grid place-items-center bg-gradient-to-br from-slate-100 via-slate-50 to-amber-50/40 font-heading text-5xl font-bold text-slate-300">
                {p.name.slice(0, 1)}
              </div>
            )}

            {/* Top Floating Badges */}
            <div className="absolute start-3 top-3 z-10 flex flex-col gap-1.5 text-[11px]">
              {discount > 0 && p.inStock && (
                <span className="inline-flex items-center rounded-xs bg-black px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white shadow-xs">
                  −{discount}%
                </span>
              )}
              {memberDiscountPercent > 0 && p.inStock && (
                <span className="inline-flex items-center gap-1 rounded-xs bg-white/95 text-slate-900 border border-slate-200/90 px-2 py-0.5 text-[9px] font-semibold tracking-wider uppercase shadow-2xs backdrop-blur-sm">
                  <span className="text-[7px] text-amber-600">✦</span>
                  <span>VIP −{memberDiscountPercent}%</span>
                </span>
              )}
              {!p.inStock ? (
                <span className="rounded-xs bg-neutral-900/90 px-2 py-0.5 text-[10px] font-medium tracking-wider uppercase text-white backdrop-blur-md shadow-xs">
                  {t("soldOut")}
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/95 px-2 py-0.5 text-[10px] font-medium text-slate-700 backdrop-blur-md shadow-2xs opacity-0 transition-opacity duration-300 group-hover:opacity-100">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                  {t("inStock")}
                </span>
              )}
            </div>

            {/* Top-Right Wishlist Heart Button */}
            <button
              type="button"
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                toggleWishlist(p.id);
              }}
              aria-label="Ajouter aux favoris"
              className={`absolute end-3 top-3 z-20 flex size-8 items-center justify-center rounded-full backdrop-blur-md transition-all duration-200 shadow-xs active:scale-90 ${
                liked
                  ? "bg-rose-500 text-white shadow-rose-500/30"
                  : "bg-white/90 text-slate-700 hover:bg-white hover:text-rose-500"
              }`}
            >
              <svg
                width="15"
                height="15"
                viewBox="0 0 24 24"
                fill={liked ? "currentColor" : "none"}
                stroke="currentColor"
                strokeWidth="2"
              >
                <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
              </svg>
            </button>

            {/* Quick-view button lives OUTSIDE the <Link> (see below) */}
          </Link>

          {/* Quick-View Hover Button — outside <Link> so click does NOT navigate */}
          <div
            className="pointer-events-none absolute inset-x-3 z-20 translate-y-3 opacity-0 transition-all duration-300 ease-out group-hover:translate-y-0 group-hover:opacity-100"
            style={{ bottom: "0.75rem" }}
          >
            <button
              type="button"
              onClick={() => openQuickView(p.slug)}
              className="pointer-events-auto flex w-full items-center justify-center gap-2 rounded-lg bg-black/90 py-2.5 text-[11px] font-medium tracking-widest uppercase text-white shadow-md backdrop-blur-md transition-colors hover:bg-black"
            >
              <span>{t("quickView")}</span>
              <span>→</span>
            </button>
          </div>

          {/* Color & Variant Image Switcher Swatches */}
          {allImages.length > 1 && (
            <div className="flex items-center gap-1.5 px-4 pt-3 pb-0.5 overflow-x-auto no-scrollbar">
              <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider me-1">
                Vues:
              </span>
              {allImages.slice(0, 5).map((imgUrl, i) => {
                const isSelected = activeIdx === i;
                return (
                  <button
                    key={imgUrl}
                    type="button"
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      setActiveIdx(i);
                    }}
                    onMouseEnter={() => setActiveIdx(i)}
                    className={`relative size-5 rounded-full overflow-hidden border transition-all duration-200 ${
                      isSelected
                        ? "border-slate-900 ring-2 ring-slate-900/30 scale-110 shadow-xs"
                        : "border-slate-200 hover:border-slate-400 opacity-70 hover:opacity-100"
                    }`}
                    title={`Changer de vue (${i + 1}/${allImages.length})`}
                  >
                    <img src={imgUrl} alt="" className="size-full object-cover" />
                  </button>
                );
              })}
              {allImages.length > 5 && (
                <span className="text-[10px] font-medium text-slate-400">
                  +{allImages.length - 5}
                </span>
              )}
            </div>
          )}

          {/* Product Details */}
          <Link href={`/products/${p.slug}`} className="flex flex-col p-4 pt-2.5">
            <h3 className="font-heading text-sm font-semibold tracking-tight text-slate-900 transition-colors group-hover:text-primary line-clamp-1">
              {p.name}
            </h3>

            <div className="mt-2 flex items-baseline justify-between gap-2">
              <div className="flex items-baseline gap-1.5 flex-wrap">
                <span className="font-heading text-base font-bold text-slate-900">
                  {formatMillimes(p.minPrice, locale, currency)}
                </span>
                {p.unitLabel && (
                  <span className="text-[11px] font-semibold text-slate-500">
                    / {p.unitLabel}
                  </span>
                )}
                {p.compareAt && (
                  <span className="text-xs text-slate-400 line-through">
                    {formatMillimes(p.compareAt, locale, currency)}
                  </span>
                )}
              </div>

              <span className="text-[11px] font-medium text-slate-400 group-hover:text-slate-600 transition-colors">
                Découvrir
              </span>
            </div>
          </Link>
        </div>
      </Tilt3D>
    </Reveal>
  );
}
