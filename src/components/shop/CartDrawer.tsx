"use client";
import { useState, useEffect } from "react";
import { AnimatePresence, motion } from "motion/react";
import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { formatMillimes } from "@/lib/money";
import { useCart } from "@/lib/shop/cart";
import { useQuote } from "@/lib/shop/useQuote";
import { useCartDrawer } from "@/lib/shop/cartDrawer";
import { Totals } from "./Totals";

function DrawerInner({ onClose }: { onClose: () => void }) {
  const t = useTranslations("shop.cart");
  const locale = useLocale();
  const { items, promo, setPromo, setQty, remove } = useCart();
  const { quote, loading, failed } = useQuote();
  const [promoInput, setPromoInput] = useState(promo);

  const money = (m: number) => formatMillimes(m, locale, quote?.currency ?? "TND");

  return (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className="flex items-center justify-between px-5 py-4 border-b border-foreground/10 shrink-0">
        <div className="flex items-center gap-2">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z" />
            <line x1="3" y1="6" x2="21" y2="6" />
            <path d="M16 10a4 4 0 0 1-8 0" />
          </svg>
          <h2 className="font-heading font-bold text-base">{t("title")}</h2>
          {items.length > 0 && (
            <span className="text-xs text-foreground/50">({items.length})</span>
          )}
        </div>
        <button
          onClick={onClose}
          className="rounded-full p-1.5 hover:bg-foreground/5 transition-colors"
          aria-label="Fermer le panier"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M18 6L6 18M6 6l12 12" />
          </svg>
        </button>
      </div>

      {/* Free shipping progress — handled by <Totals /> */}

      {/* Empty state */}
      {items.length === 0 && (
        <div className="flex flex-1 flex-col items-center justify-center gap-4 p-8 text-center">
          <div className="text-5xl">🛍️</div>
          <p className="font-heading text-xl">{t("empty")}</p>
          <button
            onClick={onClose}
            className="rounded-theme bg-primary px-6 py-2.5 text-sm font-medium text-on-primary"
          >
            {t("continue")}
          </button>
        </div>
      )}

      {/* Cart lines */}
      {items.length > 0 && (
        <ul className="flex-1 overflow-y-auto p-4 space-y-3">
          <AnimatePresence initial={false}>
            {(quote?.lines ?? []).map((l) => (
              <motion.li
                key={l.variant_id}
                layout
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 40 }}
                className="flex gap-3 rounded-xl border border-foreground/10 bg-background p-3"
              >
                <div className="size-20 shrink-0 overflow-hidden rounded-lg bg-surface">
                  {l.image && <img src={l.image} alt="" className="size-full object-cover" />}
                </div>
                <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                  <p className="text-sm font-medium line-clamp-2">{l.name ?? t("unavailable")}</p>
                  {l.unit !== null && <p className="text-xs text-foreground/50">{money(l.unit)} / u</p>}
                  {l.issue === "unavailable" && <p className="text-xs text-red-600">{t("unavailable")}</p>}
                  {l.issue === "out_of_stock" && (
                    <p className="text-xs text-red-600">
                      {t("outOfStock", { max: l.stock ?? 0 })}{" "}
                      {(l.stock ?? 0) > 0 && (
                        <button className="underline" onClick={() => setQty(l.variant_id, l.stock ?? 1)}>
                          {t("useMax")}
                        </button>
                      )}
                    </p>
                  )}
                  <div className="mt-auto flex items-center justify-between">
                    <div className="flex items-center rounded-lg border border-foreground/15">
                      <button
                        className="px-2.5 py-1 text-sm hover:bg-foreground/5 transition-colors"
                        aria-label="−"
                        onClick={() => setQty(l.variant_id, l.qty - 1)}
                        disabled={l.qty <= 1}
                      >
                        −
                      </button>
                      <span className="w-7 text-center text-xs" dir="ltr">{l.qty}</span>
                      <button
                        className="px-2.5 py-1 text-sm hover:bg-foreground/5 transition-colors"
                        aria-label="+"
                        onClick={() => setQty(l.variant_id, l.qty + 1)}
                        disabled={l.stock != null && l.qty >= l.stock}
                      >
                        +
                      </button>
                    </div>
                    <div className="flex items-center gap-2">
                      {l.line_total !== null && (
                        <span className="text-sm font-semibold">{money(l.line_total)}</span>
                      )}
                      <button
                        className="text-xs text-red-500 hover:text-red-700 transition-colors"
                        onClick={() => remove(l.variant_id)}
                        aria-label="Supprimer"
                      >
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                          <path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6" />
                        </svg>
                      </button>
                    </div>
                  </div>
                </div>
              </motion.li>
            ))}
          </AnimatePresence>

          {!quote && !failed && items.map((i) => (
            <li key={i.variantId} className="h-24 animate-pulse rounded-xl bg-surface" />
          ))}
          {failed && <p role="alert" className="text-sm text-red-600">{t("loadFailed")}</p>}
        </ul>
      )}

      {/* Footer — promo + totals + CTA */}
      {items.length > 0 && (
        <div className="shrink-0 border-t border-foreground/10 bg-background p-4 space-y-3">
          {/* Promo */}
          <form
            className="flex gap-2"
            onSubmit={(e) => { e.preventDefault(); setPromo(promoInput); }}
          >
            <input
              value={promoInput}
              onChange={(e) => setPromoInput(e.target.value.toUpperCase())}
              placeholder={t("promo")}
              dir="ltr"
              maxLength={30}
              className="w-full rounded-lg border border-foreground/15 bg-surface px-3 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-primary/30"
            />
            <button className="rounded-lg border border-foreground/15 px-3 text-xs font-medium hover:bg-foreground/5 transition-colors">
              {t("apply")}
            </button>
          </form>
          {quote?.promo && (
            <p className={`text-xs -mt-1 ${quote.promo.valid ? "text-green-700" : "text-red-600"}`}>
              {quote.promo.valid ? t("promoApplied", { code: quote.promo.code }) : t("promoInvalid")}
            </p>
          )}

          {/* Totals */}
          {quote && (
            <div className={loading ? "opacity-60 transition" : "transition"}>
              <Totals quote={quote} />
            </div>
          )}

          {/* CTA */}
          <div className="flex flex-col gap-2 pt-1">
            {quote?.can_order ? (
              <Link
                href="/checkout"
                onClick={onClose}
                className="rounded-theme bg-primary px-6 py-3 text-center text-sm font-semibold text-on-primary shadow-md transition hover:shadow-lg"
              >
                {t("checkout")}
              </Link>
            ) : (
              <span className="rounded-theme bg-foreground/10 px-6 py-3 text-center text-sm text-foreground/50">
                {t("checkout")}
              </span>
            )}
            <Link
              href="/cart"
              onClick={onClose}
              className="text-center text-xs text-foreground/50 hover:text-foreground underline transition-colors"
            >
              Voir le panier complet
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}

export function CartDrawer() {
  const { open, closeDrawer } = useCartDrawer();
  const { ready } = useCart();

  // Close on Escape
  useEffect(() => {
    const handler = (e: KeyboardEvent) => { if (e.key === "Escape") closeDrawer(); };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [closeDrawer]);

  return (
    <AnimatePresence>
      {open && (
        <>
          {/* Backdrop */}
          <motion.div
            className="fixed inset-0 z-40 bg-black/40 backdrop-blur-sm"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={closeDrawer}
          />
          {/* Drawer panel */}
          <motion.aside
            className="fixed inset-y-0 end-0 z-50 flex w-full max-w-sm flex-col bg-background shadow-2xl"
            initial={{ x: "100%" }}
            animate={{ x: 0 }}
            exit={{ x: "100%" }}
            transition={{ type: "spring", damping: 28, stiffness: 280 }}
            aria-label="Panier"
            role="dialog"
            aria-modal="true"
          >
            {!ready ? (
              <div className="flex-1 p-6 space-y-4">
                {[...Array(3)].map((_, i) => (
                  <div key={i} className="h-24 animate-pulse rounded-xl bg-surface" />
                ))}
              </div>
            ) : (
              <DrawerInner onClose={closeDrawer} />
            )}
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
}
