"use client";
import { useState, useEffect, useCallback, createContext, useContext } from "react";
import { AnimatePresence, motion } from "motion/react";
import { useLocale } from "next-intl";
import { Link } from "@/i18n/navigation";
import { formatMillimes } from "@/lib/money";
import { useCart } from "@/lib/shop/cart";
import { useCartDrawer } from "@/lib/shop/cartDrawer";
import { BackInStockForm } from "@/components/shop/BackInStockForm";
import type { ProductDetail } from "@/lib/shop/data";

// ─── Quick-View Context ────────────────────────────────────────────────────
type QuickViewCtx = {
  openQuickView: (slug: string) => void;
  closeQuickView: () => void;
};
const QuickViewContext = createContext<QuickViewCtx | null>(null);

export function QuickViewProvider({ children }: { children: React.ReactNode }) {
  const [slug, setSlug] = useState<string | null>(null);
  const openQuickView = useCallback((s: string) => setSlug(s), []);
  const closeQuickView = useCallback(() => setSlug(null), []);
  return (
    <QuickViewContext.Provider value={{ openQuickView, closeQuickView }}>
      {children}
      <QuickViewModal slug={slug} onClose={closeQuickView} />
    </QuickViewContext.Provider>
  );
}

export function useQuickView() {
  const ctx = useContext(QuickViewContext);
  if (!ctx) throw new Error("useQuickView must be inside QuickViewProvider");
  return ctx;
}

// ─── Quick-View Modal ──────────────────────────────────────────────────────
function QuickViewModal({ slug, onClose }: { slug: string | null; onClose: () => void }) {
  const locale = useLocale();
  const { add } = useCart();
  const { openDrawer } = useCartDrawer();

  const [product, setProduct] = useState<ProductDetail | null>(null);
  const [currency, setCurrency] = useState("TND");
  const [loading, setLoading] = useState(false);
  const [selectedId, setSelectedId] = useState<string>("");
  const [activeImg, setActiveImg] = useState(0);
  const [addedRecently, setAddedRecently] = useState(false);

  // Fetch product on slug change
  useEffect(() => {
    if (!slug) { setProduct(null); return; }
    setLoading(true);
    setActiveImg(0);
    setAddedRecently(false);
    fetch(`/api/shop/product?slug=${encodeURIComponent(slug)}&locale=${locale}`)
      .then((r) => r.json())
      .then((data) => {
        setProduct(data.product ?? null);
        setCurrency(data.currency ?? "TND");
        const first = data.product?.variants?.find((v: { stock: number | null }) => v.stock === null || v.stock > 0) ?? data.product?.variants?.[0];
        setSelectedId(first?.id ?? "");
      })
      .catch(() => setProduct(null))
      .finally(() => setLoading(false));
  }, [slug, locale]);

  // Close on Escape
  useEffect(() => {
    const handler = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [onClose]);

  const currentVariant = product?.variants.find((v) => v.id === selectedId) ?? product?.variants[0];
  const inStock = currentVariant ? (currentVariant.stock === null || currentVariant.stock > 0) : false;
  const money = (m: number) => formatMillimes(m, locale, currency);
  const discount = currentVariant?.compareAt
    ? Math.round((1 - currentVariant.price / currentVariant.compareAt) * 100)
    : 0;

  function handleAdd() {
    if (!currentVariant || !inStock) return;
    add(currentVariant.id, 1);
    setAddedRecently(true);
    setTimeout(() => setAddedRecently(false), 2200);
    openDrawer();
  }

  return (
    <AnimatePresence>
      {slug && (
        <>
          {/* Backdrop */}
          <motion.div
            className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
          />
          {/* Modal */}
          <motion.div
            className="fixed inset-0 z-50 flex items-center justify-center p-4"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
          >
            <motion.div
              className="relative w-full max-w-3xl overflow-hidden rounded-2xl bg-background shadow-2xl"
              initial={{ scale: 0.92, y: 24 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.92, y: 24 }}
              transition={{ type: "spring", damping: 25, stiffness: 320 }}
              onClick={(e) => e.stopPropagation()}
            >
              {/* Close btn */}
              <button
                onClick={onClose}
                className="absolute top-3 end-3 z-10 rounded-full bg-background/80 p-2 shadow-md hover:bg-background transition-colors"
                aria-label="Fermer"
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M18 6L6 18M6 6l12 12" strokeLinecap="round" />
                </svg>
              </button>

              {/* Loading skeleton */}
              {(loading || (!product && !loading)) && (
                <div className="grid md:grid-cols-2 gap-0">
                  <div className="aspect-square bg-surface animate-pulse" />
                  <div className="p-6 space-y-4">
                    {[...Array(4)].map((_, i) => (
                      <div key={i} className="h-6 rounded-lg bg-surface animate-pulse" style={{ width: `${80 - i * 15}%` }} />
                    ))}
                  </div>
                </div>
              )}

              {/* Content */}
              {product && !loading && (
                <div className="grid md:grid-cols-2 max-h-[90dvh] overflow-y-auto">
                  {/* Images */}
                  <div className="relative bg-surface">
                    <div className="h-[240px] sm:h-auto sm:aspect-square overflow-hidden">
                      <AnimatePresence mode="wait">
                        <motion.img
                          key={activeImg}
                          src={product.images[activeImg] ?? ""}
                          alt={product.name}
                          className="size-full object-contain p-2"
                          initial={{ opacity: 0 }}
                          animate={{ opacity: 1 }}
                          exit={{ opacity: 0 }}
                          transition={{ duration: 0.2 }}
                        />
                      </AnimatePresence>
                    </div>
                    {/* Thumbnails */}
                    {product.images.length > 1 && (
                      <div className="absolute bottom-3 inset-x-0 flex justify-center gap-1.5">
                        {product.images.slice(0, 5).map((img, i) => (
                          <button
                            key={i}
                            onClick={() => setActiveImg(i)}
                            className={`size-8 overflow-hidden rounded-md border-2 transition-all ${i === activeImg ? "border-primary shadow-md scale-110" : "border-transparent opacity-60 hover:opacity-100"}`}
                          >
                            <img src={img} alt="" className="size-full object-cover" />
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Info */}
                  <div className="flex flex-col gap-4 sm:gap-5 p-4 sm:p-6">
                    <div>
                      <h2 className="font-heading text-xl font-bold text-foreground leading-tight">{product.name}</h2>
                      <div className="mt-2 flex items-baseline gap-2">
                        <span className="text-2xl font-black text-foreground">
                          {currentVariant ? money(currentVariant.price) : "—"}
                        </span>
                        {currentVariant?.compareAt && (
                          <span className="text-sm line-through text-foreground/40">{money(currentVariant.compareAt)}</span>
                        )}
                        {discount > 0 && (
                          <span className="rounded-full bg-primary px-2 py-0.5 text-[11px] font-bold text-on-primary">-{discount}%</span>
                        )}
                      </div>
                    </div>

                    {/* Variants */}
                    {product.variants.length > 1 && (
                      <div>
                        <p className="mb-2 text-xs font-semibold uppercase tracking-widest text-foreground/50">Variante</p>
                        <div className="flex flex-wrap gap-2">
                          {product.variants.map((v) => {
                            const avail = v.stock === null || v.stock > 0;
                            return (
                              <button
                                key={v.id}
                                onClick={() => {
                                  setSelectedId(v.id);
                                  if (v.imageIndex != null && v.imageIndex < product.images.length) {
                                    setActiveImg(v.imageIndex);
                                  }
                                }}
                                className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-all ${
                                  v.id === selectedId
                                    ? "border-primary bg-primary/5 text-primary shadow-sm"
                                    : avail
                                    ? "border-foreground/20 hover:border-foreground/50"
                                    : "border-foreground/10 text-foreground/30 line-through cursor-not-allowed"
                                }`}
                                disabled={!avail}
                                title={!avail ? "Rupture de stock" : undefined}
                              >
                                {v.label}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* Stock indicator */}
                    {currentVariant?.stock != null && currentVariant.stock <= 5 && currentVariant.stock > 0 && (
                      <p className="text-xs text-amber-600 font-medium">⚠️ Plus que {currentVariant.stock} en stock</p>
                    )}
                    {!inStock && (
                      <p className="text-xs text-red-600 font-medium">❌ Rupture de stock</p>
                    )}

                    {/* CTA */}
                    <div className="mt-auto space-y-3">
                      <button
                        onClick={handleAdd}
                        disabled={!inStock || addedRecently}
                        className={`w-full rounded-xl py-3 text-sm font-bold transition-all ${
                          addedRecently
                            ? "bg-green-600 text-white"
                            : inStock
                            ? "bg-primary text-on-primary hover:opacity-90 shadow-md"
                            : "bg-foreground/10 text-foreground/30 cursor-not-allowed"
                        }`}
                      >
                        {addedRecently ? "✓ Ajouté au panier !" : inStock ? "Ajouter au panier" : "Indisponible"}
                      </button>
                      {!inStock && (
                        <BackInStockForm productId={product.id} variantId={currentVariant?.id} />
                      )}
                      <Link
                        href={`/products/${product.slug}`}
                        onClick={onClose}
                        className="block text-center text-xs text-foreground/50 hover:text-foreground underline transition-colors"
                      >
                        Voir la fiche complète →
                      </Link>
                    </div>
                  </div>
                </div>
              )}
            </motion.div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
