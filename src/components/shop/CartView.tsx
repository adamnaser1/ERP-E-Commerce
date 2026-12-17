"use client";
import { useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { formatMillimes } from "@/lib/money";
import { useCart } from "@/lib/shop/cart";
import { useQuote } from "@/lib/shop/useQuote";
import { Totals } from "./Totals";

export function CartView() {
  const { ready } = useCart();
  if (!ready) return <div className="h-64 animate-pulse rounded-theme bg-surface" />;
  return <CartInner />;
}

function CartInner() {
  const t = useTranslations("shop.cart");
  const locale = useLocale();
  const { items, promo, setPromo, setQty, remove } = useCart();
  const { quote, loading, failed } = useQuote();
  const [promoInput, setPromoInput] = useState(promo);

  if (items.length === 0) {
    return (
      <div className="flex flex-col items-center gap-5 py-24 text-center">
        <p className="font-heading text-3xl">{t("empty")}</p>
        <Link href="/products" className="rounded-theme bg-primary px-8 py-3 text-on-primary">{t("continue")}</Link>
      </div>
    );
  }

  const money = (m: number) => formatMillimes(m, locale, quote?.currency ?? "TND");
  const lines = quote?.lines ?? [];

  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_22rem]">
      <ul className="flex flex-col gap-4">
        <AnimatePresence initial={false}>
          {lines.map((l) => (
            <motion.li key={l.variant_id} layout initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, x: 40 }}
              className="flex gap-4 rounded-theme border bg-background p-3">
              <div className="size-24 shrink-0 overflow-hidden rounded-theme bg-surface">
                {l.image && <img src={l.image} alt="" className="size-full object-cover" />}
              </div>
              <div className="flex min-w-0 flex-1 flex-col gap-2">
                <p className="font-medium">{l.name ?? t("unavailable")}</p>
                {l.unit !== null && <p className="text-sm text-foreground/60">{money(l.unit)}</p>}
                {l.issue === "unavailable" && <p className="text-sm text-red-600">{t("unavailable")}</p>}
                {l.issue === "out_of_stock" && (
                  <p className="text-sm text-red-600">
                    {t("outOfStock", { max: l.stock ?? 0 })}{" "}
                    {(l.stock ?? 0) > 0 && <button className="underline" onClick={() => setQty(l.variant_id, l.stock ?? 1)}>{t("useMax")}</button>}
                  </p>
                )}
                <div className="mt-auto flex items-center justify-between">
                  <div className="flex items-center rounded-theme border">
                    <button className="px-3 py-1" aria-label="−" onClick={() => setQty(l.variant_id, l.qty - 1)} disabled={l.qty <= 1}>−</button>
                    <span className="w-8 text-center text-sm" dir="ltr">{l.qty}</span>
                    <button className="px-3 py-1" aria-label="+" onClick={() => setQty(l.variant_id, l.qty + 1)} disabled={l.stock != null && l.qty >= l.stock}>+</button>
                  </div>
                  {l.line_total !== null && <span className="font-semibold">{money(l.line_total)}</span>}
                  <button className="text-sm text-red-600 underline" onClick={() => remove(l.variant_id)}>{t("remove")}</button>
                </div>
              </div>
            </motion.li>
          ))}
        </AnimatePresence>
        {!quote && !failed && items.map((i) => <li key={i.variantId} className="h-28 animate-pulse rounded-theme bg-surface" />)}
        {failed && <p role="alert" className="text-sm text-red-600">{t("loadFailed")}</p>}
      </ul>

      <aside className="flex h-fit flex-col gap-5 rounded-theme border bg-background p-5 lg:sticky lg:top-24">
        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); setPromo(promoInput); }}>
          <input value={promoInput} onChange={(e) => setPromoInput(e.target.value.toUpperCase())} placeholder={t("promo")} dir="ltr" maxLength={30}
            className="w-full rounded-theme border bg-background px-3 py-2 text-sm" />
          <button className="rounded-theme border px-4 text-sm">{t("apply")}</button>
        </form>
        {quote?.promo && (
          <p className={`-mt-3 text-sm ${quote.promo.valid ? "text-green-700" : "text-red-600"}`}>
            {quote.promo.valid ? t("promoApplied", { code: quote.promo.code }) : t("promoInvalid")}
          </p>
        )}
        {quote && <div className={loading ? "opacity-60 transition" : "transition"}><Totals quote={quote} /></div>}
        {quote?.can_order ? (
          <Link href="/checkout" className="rounded-theme bg-primary px-6 py-3 text-center text-on-primary shadow-md transition hover:shadow-lg">{t("checkout")}</Link>
        ) : (
          <span className="rounded-theme bg-foreground/10 px-6 py-3 text-center text-foreground/50">{t("checkout")}</span>
        )}
        <Link href="/products" className="text-center text-sm underline">{t("continue")}</Link>
      </aside>
    </div>
  );
}
