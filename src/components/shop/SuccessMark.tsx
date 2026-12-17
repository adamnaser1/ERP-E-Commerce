"use client";
import { motion } from "motion/react";
import { useFx } from "@/lib/shop/fx";

export function SuccessMark() {
  const { motion: level } = useFx();
  const on = level !== "none";
  return (
    <motion.svg width="84" height="84" viewBox="0 0 52 52" fill="none" aria-hidden
      initial={on ? { scale: 0.6, opacity: 0 } : false} animate={{ scale: 1, opacity: 1 }} transition={{ type: "spring", stiffness: 200, damping: 14 }}>
      <circle cx="26" cy="26" r="24" className="fill-primary" />
      <motion.path d="M15 27l8 8 15-17" stroke="var(--t-on-primary)" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round"
        initial={on ? { pathLength: 0 } : false} animate={{ pathLength: 1 }} transition={{ delay: 0.25, duration: 0.5 }} />
    </motion.svg>
  );
}
