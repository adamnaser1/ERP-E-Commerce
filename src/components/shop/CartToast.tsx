"use client";
import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { useCart } from "@/lib/shop/cart";

export function CartToast() {
  const t = useTranslations("shop.common");
  const { lastAdded } = useCart();
  const [dismissed, setDismissed] = useState(0);
  const show = lastAdded !== 0 && dismissed !== lastAdded;
  useEffect(() => {
    if (!lastAdded) return;
    const id = setTimeout(() => setDismissed(lastAdded), 2800);
    return () => clearTimeout(id);
  }, [lastAdded]);

  return (
    <AnimatePresence>
      {show && (
        <motion.div role="status" initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 24 }}
          className="fixed inset-x-0 bottom-5 z-50 mx-auto flex w-fit items-center gap-4 rounded-full bg-primary px-5 py-3 text-sm text-on-primary shadow-xl">
          <span>✓ {t("added")}</span>
          <Link href="/cart" className="underline">{t("viewCart")}</Link>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
