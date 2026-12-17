"use client";
import { useState, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "motion/react";
import { formatMillimes } from "@/lib/money";
import { useCart } from "@/lib/shop/cart";
import { useWishlist } from "@/lib/shop/wishlist";
import { useCartDrawer } from "@/lib/shop/cartDrawer";
import { sendAnalyticsEvent } from "@/components/shop/AnalyticsTracker";
import { BackInStockForm } from "@/components/shop/BackInStockForm";
import type { ProductDetail } from "@/lib/shop/data";

// Known clothing & shoe sizes for automatic recognition
const KNOWN_SIZES = new Set([
  "XXS", "XS", "S", "M", "L", "XL", "XXL", "2XL", "3XL", "4XL",
  "TU", "TAILLE UNIQUE", "ONE SIZE",
  "34", "35", "36", "37", "38", "39", "40", "41", "42", "43", "44", "45", "46", "47", "48", "49", "50"
]);

function isKnownSize(str: string): boolean {
  if (!str) return false;
  return KNOWN_SIZES.has(str.trim().toUpperCase());
}

// Split label into Color and Size (supports "/", " - ", " | ", or standalone sizes/colors)
function parseVariantLabel(label: string): { color: string; size: string } {
  const trimmed = (label || "").trim();
  if (!trimmed) return { color: "", size: "" };

  const sepMatch = trimmed.match(/\s*(\/|\s\-\s|\||\:)\s*/);
  if (sepMatch && sepMatch.index != null) {
    const left = trimmed.slice(0, sepMatch.index).trim();
    const right = trimmed.slice(sepMatch.index + sepMatch[0].length).trim();
    if (isKnownSize(right)) {
      return { color: left, size: right };
    }
    if (isKnownSize(left)) {
      return { color: right, size: left };
    }
    return { color: left, size: right };
  }

  if (isKnownSize(trimmed)) {
    return { color: "", size: trimmed };
  }

  return { color: trimmed, size: "" };
}

// Helper to deduce a chic hex color from common color names
function guessColor(name: string, fallbackIdx: number): string {
  const lower = name.toLowerCase();
  if (lower.includes("noir") || lower.includes("black")) return "#18181b";
  if (lower.includes("blanc") || lower.includes("white")) return "#f8fafc";
  if (lower.includes("gris") || lower.includes("grey") || lower.includes("gray")) return "#64748b";
  if (lower.includes("bleu") || lower.includes("blue") || lower.includes("marine")) return "#1e3a8a";
  if (lower.includes("rouge") || lower.includes("red") || lower.includes("bordeaux")) return "#991b1b";
  if (lower.includes("vert") || lower.includes("green") || lower.includes("olive")) return "#166534";
  if (lower.includes("beige") || lower.includes("sable") || lower.includes("camel")) return "#d6c7b2";
  if (lower.includes("rose") || lower.includes("pink")) return "#f472b6";
  if (lower.includes("marron") || lower.includes("brown")) return "#78350f";
  if (lower.includes("doré") || lower.includes("gold") || lower.includes("jaune")) return "#eab308";

  const palette = ["#1e293b", "#475569", "#94a3b8", "#cbd5e1", "#334155"];
  return palette[fallbackIdx % palette.length];
}

export function ProductView({
  product,
  tenantId = "190d545e-3050-4d43-aa65-c6c7b9546919",
  currency,
  locale,
  translations,
}: {
  product: ProductDetail;
  tenantId?: string;
  currency: string;
  locale: string;
  translations: {
    back: string;
    description: string;
    cod: string;
    delivery: string;
    chooseOption: string;
    standard: string;
    lowStock: string;
    soldOut: string;
    addToCart: string;
    added: string;
    inStock: string;
    color?: string;
    size?: string;
    clothingSize?: string;
    shoeSize?: string;
    selectSize?: string;
    selectColor?: string;
  };
}) {
  const { add } = useCart();
  const { openDrawer } = useCartDrawer();
  const variants = product.variants;
  const images = product.images.length > 0 ? product.images : [];

  const isAvailable = (v: (typeof variants)[0]) => v.stock === null || v.stock > 0;

  // Selected variant state
  const [selectedId, setSelectedId] = useState<string>(
    () => (variants.find(isAvailable) ?? variants[0])?.id ?? ""
  );
  const [activeImgIdx, setActiveImgIdx] = useState<number>(0);
  const [qty, setQty] = useState(1);
  const [addedRecently, setAddedRecently] = useState(false);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const touchStartX = useRef<number | null>(null);
  const lightboxTouchStartX = useRef<number | null>(null);

  const currentVariant = variants.find((v) => v.id === selectedId) ?? variants[0];
  const ok = currentVariant ? isAvailable(currentVariant) : false;
  const max = currentVariant?.stock ?? 99;
  const discount = currentVariant?.compareAt
    ? Math.round((1 - currentVariant.price / currentVariant.compareAt) * 100)
    : 0;

  // Parse all variants into color & size components
  const parsedVariants = variants.map((v) => {
    const { color, size } = parseVariantLabel(v.label);
    return {
      variant: v,
      colorName: color,
      sizeName: size,
    };
  });

  const uniqueColors = Array.from(
    new Set(parsedVariants.map((p) => p.colorName).filter(Boolean))
  );
  const uniqueSizes = Array.from(
    new Set(parsedVariants.map((p) => p.sizeName).filter(Boolean))
  );

  const hasMatrix = uniqueColors.length > 0 && uniqueSizes.length > 0;
  const hasPureSizes = uniqueColors.length === 0 && uniqueSizes.length > 1;
  const hasPureColors = uniqueColors.length > 1 && uniqueSizes.length === 0;
  const hasGenericVariants =
    !hasMatrix && !hasPureSizes && !hasPureColors && variants.length > 1;

  const activeColor =
    parsedVariants.find((p) => p.variant.id === selectedId)?.colorName ||
    uniqueColors[0] ||
    "";
  const activeSize =
    parsedVariants.find((p) => p.variant.id === selectedId)?.sizeName ||
    uniqueSizes[0] ||
    "";

  // Handler when user clicks a variant / color
  const handleSelectVariant = (v: (typeof variants)[0]) => {
    setSelectedId(v.id);
    setQty(1);

    // If variant has an associated image index or matches an image, switch the main photo!
    if (v.imageIndex != null && v.imageIndex < images.length) {
      setActiveImgIdx(v.imageIndex);
    }
  };

  // Handler when user clicks an image thumbnail in the gallery
  const handleSelectImage = (idx: number) => {
    setActiveImgIdx(idx);

    // If this image corresponds to a variant, also highlight that variant!
    const matchingVariant = variants.find((v) => v.imageIndex === idx);
    if (matchingVariant) {
      setSelectedId(matchingVariant.id);
    }
  };

  const handleSelectColorAndSize = (newColor: string, newSize: string) => {
    // Try exact match
    let match = parsedVariants.find(
      (p) => p.colorName === newColor && p.sizeName === newSize
    );
    if (!match) {
      // Fallback to any available size in new color
      match =
        parsedVariants.find(
          (p) => p.colorName === newColor && isAvailable(p.variant)
        ) || parsedVariants.find((p) => p.colorName === newColor);
    }
    if (match) {
      handleSelectVariant(match.variant);
    }
  };

  const handleAddToCart = () => {
    if (!currentVariant || !ok) return;
    add(currentVariant.id, qty);
    setAddedRecently(true);
    setTimeout(() => setAddedRecently(false), 2200);
    openDrawer();

    if (tenantId) {
      sendAnalyticsEvent({
        tenantId,
        eventType: "add_to_cart",
        productId: product.id,
        metadata: { variantId: currentVariant.id, qty },
      });
    }
  };

  useEffect(() => {
    if (tenantId && product.id) {
      sendAnalyticsEvent({
        tenantId,
        eventType: "product_view",
        productId: product.id,
      });
    }
  }, [tenantId, product.id]);

  useEffect(() => {
    if (!lightboxOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setLightboxOpen(false);
      } else if (e.key === "ArrowRight" && images.length > 1) {
        handleSelectImage((activeImgIdx + 1) % images.length);
      } else if (e.key === "ArrowLeft" && images.length > 1) {
        handleSelectImage((activeImgIdx - 1 + images.length) % images.length);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lightboxOpen, activeImgIdx, images.length]);

  const currentImage = images[activeImgIdx] ?? images[0];

  return (
    <>
    <div className="grid gap-5 sm:gap-8 md:gap-10 md:grid-cols-2 animate-fade-in">
      {/* Left: Interactive Image Gallery with Synchronized Color Switching */}
      <div className="flex flex-col gap-3 sm:gap-4 min-w-0">
        {/* Main Display Image */}
        <div
          className="group relative h-[280px] sm:h-[400px] lg:h-[480px] w-full overflow-hidden rounded-2xl sm:rounded-3xl border border-slate-200/90 bg-gradient-to-b from-slate-100 to-slate-50 shadow-sm touch-pan-y select-none"
          onTouchStart={(e) => {
            touchStartX.current = e.touches[0]?.clientX ?? null;
          }}
          onTouchEnd={(e) => {
            if (touchStartX.current === null || images.length <= 1) return;
            const endX = e.changedTouches[0]?.clientX ?? touchStartX.current;
            const deltaX = endX - touchStartX.current;
            touchStartX.current = null;
            if (deltaX < -40) {
              handleSelectImage((activeImgIdx + 1) % images.length);
            } else if (deltaX > 40) {
              handleSelectImage((activeImgIdx - 1 + images.length) % images.length);
            }
          }}
        >
          <AnimatePresence initial={false}>
            {currentImage ? (
              <motion.img
                key={currentImage}
                src={currentImage}
                alt={product.name}
                decoding="async"
                onClick={() => setLightboxOpen(true)}
                className="absolute inset-0 size-full object-contain p-2 sm:p-3 transition-transform duration-500 ease-out group-hover:scale-104 cursor-zoom-in"
                initial={{ opacity: 0.4 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.14 }}
              />
            ) : (
              <div className="grid size-full place-items-center font-heading text-7xl sm:text-8xl text-slate-300">
                {product.name.slice(0, 1)}
              </div>
            )}
          </AnimatePresence>

          {/* Top Floating Badges */}
          <div className="absolute start-4 top-4 z-10 flex flex-col gap-2">
            {discount > 0 && (
              <span className="inline-flex items-center rounded-xs bg-black px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-white shadow-xs">
                −{discount}%
              </span>
            )}
            <span className="inline-flex items-center gap-1.5 rounded-xs bg-white/95 text-slate-900 border border-slate-200/90 px-2.5 py-1 text-[10px] font-semibold tracking-wider uppercase shadow-2xs backdrop-blur-sm">
              <span className="text-[8px] text-amber-600">✦</span>
              <span>VIP −5%</span>
            </span>
          </div>

          {/* Prev / Next Image Controls */}
          {images.length > 1 && (
            <>
              <button
                type="button"
                aria-label="Photo précédente"
                onClick={(e) => {
                  e.stopPropagation();
                  handleSelectImage((activeImgIdx - 1 + images.length) % images.length);
                }}
                className="absolute start-2.5 top-1/2 -translate-y-1/2 z-10 flex size-8 sm:size-9 items-center justify-center rounded-full bg-white/85 text-slate-900 shadow-sm backdrop-blur-sm transition hover:bg-white active:scale-95"
              >
                ‹
              </button>
              <button
                type="button"
                aria-label="Photo suivante"
                onClick={(e) => {
                  e.stopPropagation();
                  handleSelectImage((activeImgIdx + 1) % images.length);
                }}
                className="absolute end-2.5 top-1/2 -translate-y-1/2 z-10 flex size-8 sm:size-9 items-center justify-center rounded-full bg-white/85 text-slate-900 shadow-sm backdrop-blur-sm transition hover:bg-white active:scale-95"
              >
                ›
              </button>
            </>
          )}

          {/* Expand / Fullscreen Hint Pill */}
          {currentImage && (
            <button
              type="button"
              onClick={() => setLightboxOpen(true)}
              aria-label="Agrandir la photo"
              className="absolute bottom-3 start-3 z-10 flex items-center gap-1 rounded-full bg-white/85 px-2.5 py-1 text-[10px] font-semibold text-slate-800 shadow-sm backdrop-blur-sm transition hover:bg-white"
            >
              <span>⤢</span>
            </button>
          )}

          {/* Active View Indicator Pill */}
          {images.length > 1 && (
            <div className="absolute bottom-4 end-4 z-10 rounded-full bg-slate-900/70 px-3 py-1 text-[11px] font-semibold text-white backdrop-blur-md">
              {activeImgIdx + 1} / {images.length}
            </div>
          )}
        </div>

        {/* Thumbnail Selector Ribbon */}
        {images.length > 1 && (
          <div className="flex gap-2.5 overflow-x-auto pb-1 no-scrollbar">
            {images.map((src, idx) => {
              const isSelected = idx === activeImgIdx;
              return (
                <button
                  key={src}
                  type="button"
                  onClick={() => handleSelectImage(idx)}
                  className={`relative size-14 sm:size-18 shrink-0 overflow-hidden rounded-xl sm:rounded-2xl border-2 transition-all duration-200 ${
                    isSelected
                      ? "border-slate-900 ring-2 ring-slate-900/20 scale-102 shadow-xs"
                      : "border-slate-200 opacity-70 hover:opacity-100 hover:border-slate-400"
                  }`}
                >
                  <img src={src} alt="" className="size-full object-cover" />
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Right: Product Purchase Details & Interactive Swatches */}
      <div className="flex flex-col gap-5 sm:gap-6 min-w-0">
        <div>
          <span className="text-xs font-bold uppercase tracking-widest text-primary">
            Collection Officielle
          </span>
          <h1 className="font-heading text-xl sm:text-3xl font-extrabold tracking-tight text-slate-900 mt-1">
            {product.name}
          </h1>
        </div>

        {/* Price & Real-Time Stock Status */}
        {currentVariant && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-slate-50/80 p-3 sm:p-4 border border-slate-200/60">
            <div className="flex items-baseline gap-2 flex-wrap">
              <span className="font-heading text-2xl sm:text-3xl font-extrabold text-slate-950">
                {formatMillimes(currentVariant.price, locale, currency)}
              </span>
              {product.unitLabel && (
                <span className="text-sm font-semibold text-slate-500">
                  / {product.unitLabel}
                </span>
              )}
              {currentVariant.compareAt && (
                <span className="text-base text-slate-400 line-through">
                  {formatMillimes(currentVariant.compareAt, locale, currency)}
                </span>
              )}
            </div>

            {/* Dynamic Stock Pill */}
            <div>
              {currentVariant.stock === null ? (
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 bg-emerald-100/70 px-3 py-1 rounded-full">
                  <span className="size-1.5 rounded-full bg-emerald-500 animate-pulse" />
                  {translations.inStock}
                </span>
              ) : currentVariant.stock > 3 ? (
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 bg-emerald-100/70 px-3 py-1 rounded-full">
                  <span className="size-1.5 rounded-full bg-emerald-500" />
                  <span>{currentVariant.stock} en stock</span>
                </span>
              ) : currentVariant.stock > 0 ? (
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-800 bg-amber-100 px-3 py-1 rounded-full animate-pulse">
                  <span>⚡</span>
                  <span>Plus que {currentVariant.stock} en stock !</span>
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-rose-700 bg-rose-100 px-3 py-1 rounded-full">
                  <span>✕</span>
                  <span>{translations.soldOut}</span>
                </span>
              )}
            </div>
          </div>
        )}

        {/* OPTION SELECTION INTERFACES */}

        {/* CASE 1: Full 2D Matrix (Clothing Color + Size) */}
        {hasMatrix && (
          <div className="space-y-4">
            {/* Color Swatch Bar */}
            <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-2xs space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  {translations.color || "Couleur"}
                </span>
                <span className="text-xs font-bold text-slate-900">
                  {activeColor}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2.5">
                {uniqueColors.map((colorName, i) => {
                  const isSelected =
                    colorName.toLowerCase() === activeColor.toLowerCase();
                  const sampleVariant = parsedVariants.find(
                    (p) => p.colorName === colorName
                  )?.variant;
                  const colorHex =
                    sampleVariant?.color || guessColor(colorName, i);
                  const isLight =
                    colorHex.toLowerCase() === "#ffffff" ||
                    colorHex.toLowerCase() === "#fff" ||
                    colorHex.toLowerCase() === "#f8fafc";
                  const linkedImage =
                    sampleVariant?.imageIndex != null &&
                    images[sampleVariant.imageIndex]
                      ? images[sampleVariant.imageIndex]
                      : null;

                  return (
                    <button
                      key={colorName}
                      type="button"
                      onClick={() =>
                        handleSelectColorAndSize(colorName, activeSize)
                      }
                      className={`group relative flex items-center gap-2 rounded-xl border-2 px-3.5 py-2 text-xs font-bold transition-all duration-200 ${
                        isSelected
                          ? "border-slate-900 bg-white text-slate-950 shadow-sm ring-2 ring-slate-900/20 scale-102"
                          : "border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50"
                      }`}
                    >
                      {linkedImage ? (
                        <span className="size-4 rounded-full overflow-hidden border border-slate-300 shrink-0">
                          <img
                            src={linkedImage}
                            alt=""
                            className="size-full object-cover"
                          />
                        </span>
                      ) : (
                        <span
                          className={`size-3.5 rounded-full border shrink-0 ${
                            isLight ? "border-slate-300" : "border-black/20"
                          }`}
                          style={{ backgroundColor: colorHex }}
                        />
                      )}
                      <span>{colorName}</span>
                      {isSelected && (
                        <span className="ms-0.5 text-slate-900 font-bold">✓</span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Size Buttons Grid with Live Stock Status */}
            <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-2xs space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  {translations.clothingSize || "Taille (Prêt-à-porter)"}
                </span>
                <span className="text-xs font-bold text-slate-900">
                  {activeSize}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2.5">
                {uniqueSizes.map((sizeName) => {
                  const isSelected = sizeName === activeSize;
                  const matchingCombo = parsedVariants.find(
                    (p) =>
                      p.colorName === activeColor && p.sizeName === sizeName
                  );
                  const isAvail = matchingCombo
                    ? isAvailable(matchingCombo.variant)
                    : false;
                  const stockNum = matchingCombo?.variant?.stock;

                  return (
                    <button
                      key={sizeName}
                      type="button"
                      disabled={!isAvail}
                      onClick={() =>
                        handleSelectColorAndSize(activeColor, sizeName)
                      }
                      className={`relative min-w-14 rounded-xl border-2 px-3.5 py-2.5 text-xs font-bold transition-all duration-200 flex flex-col items-center justify-center ${
                        isSelected
                          ? "border-slate-900 bg-slate-900 text-white shadow-md ring-2 ring-slate-900/20 scale-105"
                          : "border-slate-200 bg-white text-slate-800 hover:border-slate-400 hover:bg-slate-50"
                      } disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-300 disabled:border-slate-200`}
                    >
                      <span className={!isAvail ? "line-through" : ""}>
                        {sizeName}
                      </span>
                      {isAvail && stockNum != null && stockNum <= 3 && (
                        <span
                          className={`text-[9px] font-semibold mt-0.5 ${
                            isSelected ? "text-amber-300" : "text-amber-600"
                          }`}
                        >
                          {stockNum === 1 ? "1 restant" : `${stockNum} rest.`}
                        </span>
                      )}
                      {!isAvail && (
                        <span className="text-[9px] text-rose-500 font-semibold mt-0.5">
                          {translations.soldOut || "Épuisé"}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* CASE 2: Standalone Clothing / Shoe Sizes (No Color Split) */}
        {hasPureSizes && (
          <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-2xs space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                {translations.selectSize || "Sélectionnez votre taille"}
              </span>
              <span className="text-xs font-bold text-slate-900">
                {currentVariant?.label}
              </span>
            </div>

            <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-2.5 pt-1">
              {variants.map((v) => {
                const isSelected = v.id === selectedId;
                const isAvail = isAvailable(v);
                return (
                  <button
                    key={v.id}
                    type="button"
                    disabled={!isAvail}
                    onClick={() => handleSelectVariant(v)}
                    className={`rounded-xl border-2 p-3 text-center transition-all duration-200 flex flex-col items-center justify-center ${
                      isSelected
                        ? "border-slate-900 bg-slate-900 text-white shadow-md ring-2 ring-slate-900/20 scale-102"
                        : "border-slate-200 bg-white text-slate-800 hover:border-slate-400 hover:bg-slate-50"
                    } disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-300 disabled:border-slate-200`}
                  >
                    <span className={`text-sm font-extrabold ${!isAvail ? "line-through" : ""}`}>
                      {v.label}
                    </span>
                    {isAvail ? (
                      v.stock != null && v.stock <= 3 ? (
                        <span className={`text-[10px] font-bold mt-1 ${isSelected ? "text-amber-300" : "text-amber-600"}`}>
                          {v.stock === 1 ? "1 pièce !" : `Plus que ${v.stock}`}
                        </span>
                      ) : (
                        <span className={`text-[10px] mt-1 ${isSelected ? "text-slate-300" : "text-slate-500"}`}>
                          {translations.inStock || "En stock"}
                        </span>
                      )
                    ) : (
                      <span className="text-[10px] text-rose-500 font-bold mt-1">
                        {translations.soldOut || "Épuisé"}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* CASE 3: Standalone Colors */}
        {hasPureColors && (
          <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-2xs space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                {translations.color || "Couleur"}
              </span>
              <span className="text-xs font-bold text-slate-900">
                {currentVariant?.label}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              {variants.map((v, i) => {
                const isSelected = v.id === selectedId;
                const isAvail = isAvailable(v);
                const colorHex = v.color || guessColor(v.label, i);
                const isLight =
                  colorHex.toLowerCase() === "#ffffff" ||
                  colorHex.toLowerCase() === "#fff" ||
                  colorHex.toLowerCase() === "#f8fafc";
                const linkedImage =
                  v.imageIndex != null && images[v.imageIndex]
                    ? images[v.imageIndex]
                    : null;

                return (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => handleSelectVariant(v)}
                    disabled={!isAvail}
                    className={`group relative flex items-center gap-2.5 rounded-2xl border-2 px-4 py-2.5 text-xs font-bold transition-all duration-200 ${
                      isSelected
                        ? "border-slate-900 bg-white text-slate-950 shadow-md ring-2 ring-slate-900/20 scale-102"
                        : "border-slate-200 bg-white text-slate-700 hover:border-slate-400 hover:bg-slate-50"
                    } disabled:cursor-not-allowed disabled:opacity-40`}
                  >
                    {linkedImage ? (
                      <span className="size-5 rounded-full overflow-hidden border border-slate-300 shrink-0 shadow-2xs">
                        <img
                          src={linkedImage}
                          alt=""
                          className="size-full object-cover"
                        />
                      </span>
                    ) : (
                      <span
                        className={`size-4 rounded-full border shrink-0 shadow-2xs ${
                          isLight ? "border-slate-300" : "border-black/20"
                        }`}
                        style={{ backgroundColor: colorHex }}
                      />
                    )}

                    <span>{v.label || translations.standard}</span>

                    {isSelected && (
                      <span className="ms-0.5 flex size-4 items-center justify-center rounded-full bg-slate-900 text-white">
                        <svg
                          width="10"
                          height="10"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="3"
                        >
                          <polyline points="20 6 9 17 4 12" />
                        </svg>
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* CASE 4: Generic Options / Declinations */}
        {hasGenericVariants && (
          <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-2xs space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                {translations.chooseOption || "Options disponibles"}
              </span>
              <span className="text-xs font-bold text-slate-900">
                {currentVariant?.label}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              {variants.map((v) => {
                const isSelected = v.id === selectedId;
                const isAvail = isAvailable(v);
                return (
                  <button
                    key={v.id}
                    type="button"
                    disabled={!isAvail}
                    onClick={() => handleSelectVariant(v)}
                    className={`rounded-xl border-2 px-4 py-2 text-xs font-bold transition-all duration-200 ${
                      isSelected
                        ? "border-slate-900 bg-slate-900 text-white shadow-sm ring-2 ring-slate-900/20"
                        : "border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50"
                    } disabled:cursor-not-allowed disabled:line-through disabled:opacity-40`}
                  >
                    <span>{v.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Connected Member Advantage Notice */}
        <div className="flex items-center gap-3 rounded-xl border border-neutral-200 bg-neutral-50/80 p-3.5">
          <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-black text-[11px] text-amber-300 font-serif">
            ✦
          </span>
          <p className="text-xs text-neutral-700 leading-relaxed">
            <strong className="text-black font-semibold uppercase tracking-wider text-[11px]">
              Privilège Membre :
            </strong>{" "}
            Connectez-vous pour appliquer automatiquement{" "}
            <strong className="text-black">−5% de remise</strong> sur votre
            commande.
          </p>
        </div>

        {/* Quantity Selector & Add to Cart Action */}
        <div className="flex items-center gap-2 sm:gap-3 pt-2 min-w-0">
          {/* Quantity Controls */}
          <div className="flex shrink-0 items-center rounded-2xl border border-slate-200 bg-slate-50 p-1">
            <button
              type="button"
              className="flex size-8 sm:size-9 items-center justify-center rounded-xl text-slate-600 transition hover:bg-white hover:text-slate-950 active:scale-95 disabled:opacity-40"
              onClick={() => setQty((q) => Math.max(1, q - 1))}
              disabled={!ok}
            >
              −
            </button>
            <span
              className="w-8 sm:w-10 text-center font-bold text-slate-900 text-sm"
              dir="ltr"
            >
              {qty}
            </span>
            <button
              type="button"
              className="flex size-8 sm:size-9 items-center justify-center rounded-xl text-slate-600 transition hover:bg-white hover:text-slate-950 active:scale-95 disabled:opacity-40"
              onClick={() => setQty((q) => Math.min(max, q + 1))}
              disabled={!ok}
            >
              +
            </button>
          </div>

          {/* Add to Cart Button */}
          <motion.button
            type="button"
            whileTap={{ scale: 0.98 }}
            disabled={!ok}
            onClick={handleAddToCart}
            className={`min-w-0 flex-1 rounded-2xl py-3.5 px-3 sm:px-6 font-bold text-xs sm:text-sm shadow-md transition-all duration-200 active:scale-98 disabled:opacity-50 truncate ${
              addedRecently
                ? "bg-black text-white shadow-black/20"
                : "bg-slate-950 text-white hover:bg-slate-800 shadow-slate-950/20"
            }`}
          >
            {addedRecently ? (
              <span className="inline-flex items-center gap-2">
                <svg
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.5"
                >
                  <polyline points="20 6 9 17 4 12" />
                </svg>
                <span>{translations.added}</span>
              </span>
            ) : ok ? (
              <span>{translations.addToCart}</span>
            ) : (
              <span>{translations.soldOut}</span>
            )}
          </motion.button>

          {/* Wishlist Heart Button */}
          <WishlistToggleButton productId={product.id} />
        </div>

        {/* Back-in-Stock Alert when selected variant is sold out */}
        {!ok && (
          <BackInStockForm productId={product.id} variantId={currentVariant?.id} />
        )}

        {/* Flexible Product Specifications (Industry-agnostic) */}
        {(product.specs.length > 0 || (product.weightGrams != null && product.weightGrams > 0)) && (
          <div className="border-t border-slate-200/80 pt-5">
            <h3 className="font-heading text-sm font-bold text-slate-900 mb-3">
              {locale === "ar" ? "المواصفات" : locale === "en" ? "Specifications" : "Caractéristiques"}
            </h3>
            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
              {product.specs.map((spec, idx) => (
                <div
                  key={`${spec.key}-${idx}`}
                  className="flex items-center justify-between gap-2 rounded-xl border border-slate-200/70 bg-slate-50/70 px-3 py-2"
                >
                  <dt className="font-semibold text-slate-500">{spec.key}</dt>
                  <dd className="font-bold text-slate-900 text-end">{spec.value}</dd>
                </div>
              ))}
              {product.weightGrams != null && product.weightGrams > 0 && (
                <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-200/70 bg-slate-50/70 px-3 py-2">
                  <dt className="font-semibold text-slate-500">
                    {locale === "ar" ? "الوزن" : locale === "en" ? "Weight" : "Poids"}
                  </dt>
                  <dd className="font-bold text-slate-900">
                    {product.weightGrams >= 1000
                      ? `${(product.weightGrams / 1000).toFixed(2)} kg`
                      : `${product.weightGrams} g`}
                  </dd>
                </div>
              )}
            </dl>
          </div>
        )}

        {/* Description Accordion / Text */}
        {product.description && (
          <div className="border-t border-slate-200/80 pt-6">
            <h3 className="font-heading text-sm font-bold text-slate-900 mb-2">
              {translations.description}
            </h3>
            <p className="text-xs sm:text-sm leading-relaxed text-slate-600 whitespace-pre-line">
              {product.description}
            </p>
          </div>
        )}

        {/* Trust & Delivery Guarantees */}
        <div className="rounded-xl border border-neutral-200/80 bg-neutral-50/50 p-4 space-y-2.5 text-xs text-neutral-600">
          <div className="flex items-center gap-2.5">
            <svg
              width="15"
              height="15"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              className="text-neutral-900 shrink-0"
            >
              <rect x="2" y="6" width="20" height="12" rx="2" />
              <circle cx="12" cy="12" r="2" />
              <path d="M6 12h.01M18 12h.01" />
            </svg>
            <span>{translations.cod}</span>
          </div>
          <div className="flex items-center gap-2.5">
            <svg
              width="15"
              height="15"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              className="text-neutral-900 shrink-0"
            >
              <path d="M5 18H3c-.6 0-1-.4-1-1V7c0-.6.4-1 1-1h10c.6 0 1 .4 1 1v11" />
              <path d="M14 9h4l4 4v4c0 .6-.4 1-1 1h-2" />
              <circle cx="7" cy="18" r="2" />
              <circle cx="17" cy="18" r="2" />
            </svg>
            <span>{translations.delivery}</span>
          </div>
          <div className="flex items-center gap-2.5">
            <svg
              width="15"
              height="15"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              className="text-neutral-900 shrink-0"
            >
              <path d="M3 12a9 9 0 0 1 15-6.7L21 8" />
              <path d="M21 3v5h-5" />
              <path d="M21 12a9 9 0 0 1-15 6.7L3 16" />
              <path d="M3 21v-5h5" />
            </svg>
            <span>Échange ou retour sous 14 jours si non satisfait</span>
          </div>
        </div>
      </div>
    </div>

    {/* Sticky Mobile Add-to-Cart Bar */}
    <div className="fixed inset-x-0 bottom-0 z-[60] md:hidden pb-safe">
      <div className="border-t border-slate-200 bg-background/95 backdrop-blur-md px-4 py-3 flex items-center gap-3 shadow-2xl">
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold truncate text-foreground">{product.name}</p>
          {currentVariant && (
            <p className="text-sm font-black text-foreground">
              {formatMillimes(currentVariant.price, locale, currency)}
            </p>
          )}
        </div>
        <motion.button
          onClick={handleAddToCart}
          disabled={!ok || addedRecently}
          whileTap={{ scale: 0.96 }}
          className={`shrink-0 rounded-xl px-5 py-2.5 text-sm font-bold shadow-md transition-all ${
            addedRecently
              ? "bg-green-600 text-white"
              : ok
              ? "bg-primary text-on-primary hover:opacity-90"
              : "bg-foreground/10 text-foreground/30 cursor-not-allowed"
          }`}
        >
          {addedRecently ? "✓ Ajouté !" : ok ? translations.addToCart : translations.soldOut}
        </motion.button>
      </div>
    </div>
    {/* Full-Screen Swipeable Photo Lightbox */}
    <AnimatePresence>
      {lightboxOpen && currentImage && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-label={product.name}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          onClick={() => setLightboxOpen(false)}
          onTouchStart={(e) => {
            lightboxTouchStartX.current = e.touches[0]?.clientX ?? null;
          }}
          onTouchEnd={(e) => {
            if (lightboxTouchStartX.current === null || images.length <= 1) return;
            const endX = e.changedTouches[0]?.clientX ?? lightboxTouchStartX.current;
            const deltaX = endX - lightboxTouchStartX.current;
            lightboxTouchStartX.current = null;
            if (deltaX < -40) {
              handleSelectImage((activeImgIdx + 1) % images.length);
            } else if (deltaX > 40) {
              handleSelectImage((activeImgIdx - 1 + images.length) % images.length);
            }
          }}
          className="fixed inset-0 z-[80] flex flex-col items-center justify-between bg-black/95 p-4 sm:p-6 backdrop-blur-md select-none"
        >
          {/* Top Bar: Counter + Close */}
          <div className="flex w-full max-w-4xl items-center justify-between text-white">
            <span className="rounded-full bg-white/10 px-3 py-1 text-xs font-semibold">
              {activeImgIdx + 1} / {images.length}
            </span>
            <button
              type="button"
              aria-label="Fermer"
              onClick={() => setLightboxOpen(false)}
              className="flex size-10 items-center justify-center rounded-full bg-white/15 text-lg font-bold text-white transition hover:bg-white/25"
            >
              ✕
            </button>
          </div>

          {/* Center Image + Arrows */}
          <div
            className="relative flex flex-1 w-full max-w-4xl items-center justify-center my-2"
            onClick={(e) => e.stopPropagation()}
          >
            {images.length > 1 && (
              <button
                type="button"
                aria-label="Photo précédente"
                onClick={() => handleSelectImage((activeImgIdx - 1 + images.length) % images.length)}
                className="absolute start-1 sm:start-3 z-10 flex size-10 sm:size-11 items-center justify-center rounded-full bg-white/15 text-xl text-white backdrop-blur-sm transition hover:bg-white/25 active:scale-95"
              >
                ‹
              </button>
            )}

            <motion.img
              key={currentImage}
              src={currentImage}
              alt={product.name}
              initial={{ opacity: 0.5, scale: 0.97 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.16 }}
              className="max-h-[72dvh] max-w-[92vw] sm:max-w-[82vw] rounded-2xl object-contain shadow-2xl"
            />

            {images.length > 1 && (
              <button
                type="button"
                aria-label="Photo suivante"
                onClick={() => handleSelectImage((activeImgIdx + 1) % images.length)}
                className="absolute end-1 sm:end-3 z-10 flex size-10 sm:size-11 items-center justify-center rounded-full bg-white/15 text-xl text-white backdrop-blur-sm transition hover:bg-white/25 active:scale-95"
              >
                ›
              </button>
            )}
          </div>

          {/* Bottom Thumbnail Strip */}
          {images.length > 1 ? (
            <div
              className="flex max-w-full gap-2 overflow-x-auto pb-1 no-scrollbar"
              onClick={(e) => e.stopPropagation()}
            >
              {images.map((src, idx) => (
                <button
                  key={src}
                  type="button"
                  onClick={() => handleSelectImage(idx)}
                  className={`size-13 sm:size-15 shrink-0 overflow-hidden rounded-xl border-2 transition ${
                    idx === activeImgIdx
                      ? "border-white scale-105 opacity-100"
                      : "border-transparent opacity-50 hover:opacity-90"
                  }`}
                >
                  <img src={src} alt="" className="size-full object-cover" />
                </button>
              ))}
            </div>
          ) : (
            <div className="h-2" />
          )}
        </motion.div>
      )}
    </AnimatePresence>
    </>
  );
}

function WishlistToggleButton({ productId }: { productId: string }) {
  const { isWishlisted, toggleWishlist } = useWishlist();
  const liked = isWishlisted(productId);

  return (
    <motion.button
      type="button"
      whileTap={{ scale: 0.92 }}
      onClick={() => toggleWishlist(productId)}
      aria-label={liked ? "Retirer des favoris" : "Ajouter aux favoris"}
      title={liked ? "Retirer des favoris" : "Ajouter aux favoris"}
      className={`flex size-12 shrink-0 items-center justify-center rounded-2xl border transition-all duration-200 ${
        liked
          ? "border-rose-200 bg-rose-50 text-rose-500 shadow-xs"
          : "border-slate-200 bg-white text-slate-600 hover:border-rose-200 hover:text-rose-500"
      }`}
    >
      <svg
        width="20"
        height="20"
        viewBox="0 0 24 24"
        fill={liked ? "currentColor" : "none"}
        stroke="currentColor"
        strokeWidth="1.8"
      >
        <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
      </svg>
    </motion.button>
  );
}
