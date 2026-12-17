"use client";
import { useLocale, useTranslations } from "next-intl";
import { formatMillimes } from "@/lib/money";
import type { Quote } from "@/lib/shop/types";

export function Totals({ quote }: { quote: Quote }) {
  const t = useTranslations("shop.cart");
  const locale = useLocale();
  const money = (m: number) => formatMillimes(m, locale, quote.currency);
  const remaining =
    quote.free_shipping_over != null && quote.shipping > 0
      ? quote.free_shipping_over - (quote.subtotal - quote.discount)
      : 0;
  const progress = quote.free_shipping_over
    ? Math.min(100, ((quote.subtotal - quote.discount) / quote.free_shipping_over) * 100)
    : 0;

  return (
    <div className="flex flex-col gap-2.5 text-xs">
      {remaining > 0 && (
        <div className="mb-2 rounded-2xl border border-black/10 bg-slate-50 p-3.5">
          <p className="font-semibold text-slate-800 text-[11px] tracking-wide">
            {t("freeShippingProgress", { amount: money(remaining) })}
          </p>
          <div className="mt-2 h-1 overflow-hidden rounded-full bg-slate-200">
            <div
              className="h-full rounded-full bg-black transition-all duration-500"
              style={{ width: `${progress}%` }}
            />
          </div>
        </div>
      )}

      <div className="flex justify-between text-slate-600">
        <span>{t("subtotal")}</span>
        <span className="font-semibold text-slate-900">{money(quote.subtotal)}</span>
      </div>

      {quote.member_discount != null && quote.member_discount > 0 && (
        <div className="flex justify-between text-black font-semibold bg-slate-100 px-3 py-2 rounded-xl">
          <span className="inline-flex items-center gap-1.5 uppercase tracking-wider text-[11px]">
            <span>✦</span>
            <span>Remise Membre ({quote.member_discount_percent ?? 5}%)</span>
          </span>
          <span className="font-bold">−{money(quote.member_discount)}</span>
        </div>
      )}

      {quote.discount > 0 && (!quote.member_discount || quote.discount > quote.member_discount) && (
        <div className="flex justify-between text-slate-900 font-semibold bg-slate-100 px-3 py-2 rounded-xl">
          <span className="inline-flex items-center gap-1.5 uppercase tracking-wider text-[11px]">
            <span>✦</span>
            <span>
              {quote.loyalty_discount && quote.loyalty_discount > 0 && !quote.promo?.valid
                ? `Points fidélité (${quote.loyalty_points_used ?? 0} pts)`
                : quote.member_discount
                ? "Code Promotionnel"
                : t("discount")}
            </span>
          </span>
          <span className="font-bold">
            −{money(quote.member_discount ? quote.discount - quote.member_discount : quote.discount)}
          </span>
        </div>
      )}

      {(quote.loyalty_points_earned ?? 0) > 0 && (
        <div className="flex items-center justify-between rounded-xl border border-amber-200/70 bg-amber-50/70 px-3 py-1.5 text-[11px] font-semibold text-amber-800">
          <span>🎁 Points gagnés</span>
          <span>+{quote.loyalty_points_earned} pts</span>
        </div>
      )}

      <div className="flex flex-col gap-0.5">
        <div className="flex justify-between text-slate-600">
          <span>{t("shipping")} {quote.zone_name ? `(${quote.zone_name})` : ""}</span>
          <span className="font-semibold">
            {quote.shipping === 0 ? (
              <span className="text-emerald-700 font-bold uppercase tracking-wider text-[11px]">
                {t("free")} 🎉
              </span>
            ) : (
              <span className="text-slate-900">{money(quote.shipping)}</span>
            )}
          </span>
        </div>
        {quote.estimated_delivery && (
          <p className="text-[10px] text-slate-400">
            ⏱️ Délai estimé : <span className="font-medium text-slate-600">{quote.estimated_delivery}</span>
          </p>
        )}
      </div>

      <div className="mt-2 flex items-baseline justify-between border-t border-black/10 pt-3">
        <span className="font-heading text-sm font-bold uppercase tracking-wider text-black">{t("total")}</span>
        <span className="font-heading text-xl font-black text-black">
          {money(quote.total)}
        </span>
      </div>

      <p className="text-[11px] text-slate-400">
        {t("includesTva", { amount: money(quote.tva) })}
      </p>
    </div>
  );
}
