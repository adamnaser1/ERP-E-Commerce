"use client";
import { motion } from "motion/react";
import { useFx } from "@/lib/shop/fx";

/** Fade/slide-in on scroll. Intensity follows the shop's animation level (and the visitor's reduced-motion setting). */
export function Reveal({ children, delay = 0, className }: { children: React.ReactNode; delay?: number; className?: string }) {
  const { motion: level } = useFx();
  if (level === "none") return <div className={className}>{children}</div>;
  const y = level === "rich" ? 36 : 16;
  return (
    <motion.div className={className} initial={{ opacity: 0, y }} whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-60px" }} transition={{ duration: 0.55, delay, ease: [0.22, 1, 0.36, 1] }}>
      {children}
    </motion.div>
  );
}
