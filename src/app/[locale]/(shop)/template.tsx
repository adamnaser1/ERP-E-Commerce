"use client";
import { motion } from "motion/react";
import { useFx } from "@/lib/shop/fx";

// Soft page-to-page fade (skipped when animations are off or the visitor prefers reduced motion).
export default function ShopTemplate({ children }: { children: React.ReactNode }) {
  const { motion: level } = useFx();
  if (level === "none") return <>{children}</>;
  return <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3 }}>{children}</motion.div>;
}
