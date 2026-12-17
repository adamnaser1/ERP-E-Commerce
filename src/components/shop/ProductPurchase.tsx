"use client";
import { useState } from "react";
import { motion } from "motion/react";
import { useLocale, useTranslations } from "next-intl";
import { formatMillimes } from "@/lib/money";
import { useCart } from "@/lib/shop/cart";

export type PurchaseVariant = { id: string; label: string; price: number; compareAt: number | null; stock: number | null };

export function ProductPurchase({ variants, currency }: { variants: PurchaseVariant[]; currency: string }) {
  const t = useTranslations("shop.product");
  const tc = useTranslations("shop.common");
  const locale = useLocale();
  const { add } = useCart();
  const available = (v: PurchaseVariant) => v.stock === null || v.stock > 0;
  const [id, setId] = useState(() => (variants.find(available) ?? variants[0])?.id);
  const [qty, setQty] = useState(1);

  const v = variants.find((x) => x.id === id) ?? variants[0];
  if (!v) return null;
  const ok = available(v);
  const max = v.stock ?? 99;
  const discount = v.compareAt ? Math.round((1 - v.price / v.compareAt) * 100) : 0;
  const showOptions = variants.length > 1 || variants[0].label !== "";

  return (
    <div className="flex flex-col gap-5">
      <p className="flex items-baseline gap-3 text-2xl">
        <span className="font-semibold">{formatMillimes(v.price, locale, currency)}</span>
        {v.compareAt && <span className="text-base text-foreground/50 line-through">{formatMillimes(v.compareAt, locale, currency)}</span>}
        {discount > 0 && <span className="rounded-full bg-accent px-2 py-0.5 text-xs font-semibold text-on-accent">−{discount}%</span>}
      </p>

      {showOptions && (
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 text-sm text-foreground/70">{t("chooseOption")}</legend>
          <div className="flex flex-wrap gap-2">
            {variants.map((o) => (
              <button key={o.id} type="button" onClick={() => { setId(o.id); setQty(1); }} aria-pressed={o.id === v.id} disabled={!available(o)}
                className={`rounded-theme border px-4 py-2 text-sm transition ${o.id === v.id ? "border-primary bg-primary text-on-primary" : "bg-background hover:border-primary"} disabled:cursor-not-allowed disabled:line-through disabled:opacity-40`}>
                {o.label || t("standard")}
              </button>
            ))}
          </div>
        </fieldset>
      )}

      {ok && v.stock !== null && v.stock <= 5 && <p className="text-sm text-accent">{t("lowStock", { count: v.stock })}</p>}
      {!ok && <p className="text-sm font-medium text-red-600">{tc("soldOut")}</p>}

      <div className="flex gap-3">
        <div className="flex items-center rounded-theme border bg-background">
          <button type="button" className="px-4 py-3" aria-label="−" onClick={() => setQty((q) => Math.max(1, q - 1))} disabled={!ok}>−</button>
          <span className="w-8 text-center" dir="ltr">{qty}</span>
          <button type="button" className="px-4 py-3" aria-label="+" onClick={() => setQty((q) => Math.min(max, q + 1))} disabled={!ok}>+</button>
        </div>
        <motion.button type="button" whileTap={{ scale: 0.97 }} disabled={!ok} onClick={() => add(v.id, qty)}
          className="flex-1 rounded-theme bg-primary px-6 py-3 text-on-primary shadow-md transition hover:shadow-lg disabled:opacity-50">
          {tc("addToCart")}
        </motion.button>
      </div>
    </div>
  );
}
