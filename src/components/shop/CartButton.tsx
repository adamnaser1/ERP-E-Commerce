"use client";
import { motion } from "motion/react";
import { useTranslations } from "next-intl";
import { useCart } from "@/lib/shop/cart";
import { useFx } from "@/lib/shop/fx";
import { useCartDrawer } from "@/lib/shop/cartDrawer";

export function CartButton() {
  const t = useTranslations("shop.nav");
  const { count, ready, lastAdded } = useCart();
  const { motion: level } = useFx();
  const { openDrawer } = useCartDrawer();

  return (
    <button
      onClick={openDrawer}
      className="group relative flex items-center p-1.5 text-black hover:opacity-70 transition-opacity dark:text-white"
      aria-label={t("cart")}
      title={t("cart")}
    >
      <div className="relative flex items-center justify-center">
        {/* Zen Haute Couture shopping bag icon */}
        <svg
          width="21"
          height="21"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.3"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="transition-transform group-hover:scale-105"
          aria-hidden
        >
          <path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z" />
          <line x1="3" y1="6" x2="21" y2="6" />
          <path d="M16 10a4 4 0 0 1-8 0" />
        </svg>

        {ready && count > 0 && (
          <motion.span
            key={lastAdded}
            className="absolute -top-1.5 -right-2 flex h-4 min-w-4 items-center justify-center rounded-full bg-black px-1 text-[9px] font-bold text-white shadow-xs"
            animate={level === "none" ? undefined : { scale: [1, 1.25, 1] }}
            transition={{ duration: 0.25, ease: "easeOut" }}
          >
            {count}
          </motion.span>
        )}
      </div>
    </button>
  );
}
