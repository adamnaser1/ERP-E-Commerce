"use client";
import { motion } from "motion/react";
import { Link } from "@/i18n/navigation";
import { useFx } from "@/lib/shop/fx";
import { HeroVisual } from "./HeroVisual";

export function Hero({ title, subtitle, cta }: { title: string; subtitle: string; cta: string }) {
  const { motion: level } = useFx();
  const anim = (delay: number) =>
    level === "none"
      ? {}
      : {
          initial: { opacity: 0, y: 24 },
          animate: { opacity: 1, y: 0 },
          transition: { duration: 0.7, delay, ease: [0.22, 1, 0.36, 1] as const },
        };

  return (
    <section className="relative overflow-hidden bg-gradient-to-b from-slate-50 via-white to-slate-50/60 border-b border-slate-200/70">
      {/* Background Decorative Blur Orbs */}
      <div className="pointer-events-none absolute -top-40 -left-40 h-96 w-96 rounded-full bg-primary/8 blur-3xl" />
      <div className="pointer-events-none absolute top-1/2 -right-40 h-96 w-96 rounded-full bg-accent/8 blur-3xl" />

      <div className="relative mx-auto grid max-w-6xl items-center gap-8 sm:gap-12 px-5 py-8 sm:py-16 md:grid-cols-2 md:py-24">
        <div className="flex flex-col items-start gap-5 sm:gap-6">
          {/* Chic Floating Badge */}
          <motion.div {...anim(0)}>
            <span className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white/90 px-3.5 py-1.5 text-xs font-bold text-slate-700 shadow-2xs backdrop-blur-md">
              <span className="flex h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
              <span>Collection Exclusive · 2026</span>
            </span>
          </motion.div>

          {/* Heading */}
          <motion.h1
            {...anim(0.1)}
            className="font-heading text-3xl leading-tight font-extrabold tracking-tight text-slate-950 sm:text-5xl lg:text-6xl"
          >
            {title}
          </motion.h1>

          {/* Subtitle */}
          <motion.p
            {...anim(0.2)}
            className="max-w-lg text-base sm:text-lg leading-relaxed text-slate-600 font-normal"
          >
            {subtitle}
          </motion.p>

          {/* Actions & Badges */}
          <motion.div {...anim(0.3)} className="flex flex-wrap items-center gap-4 pt-2">
            <Link
              href="/products"
              className="group relative inline-flex items-center gap-3 overflow-hidden rounded-2xl bg-slate-950 px-8 py-3.5 text-sm font-bold text-white shadow-lg shadow-slate-950/20 transition-all hover:bg-slate-800 hover:shadow-xl hover:-translate-y-0.5 active:scale-98"
            >
              <span>{cta}</span>
              <span className="transition-transform group-hover:translate-x-1">→</span>
            </Link>

            <Link
              href="/cart"
              className="inline-flex items-center gap-2 rounded-2xl border border-neutral-200 bg-white px-5 py-3.5 text-sm font-semibold text-neutral-800 shadow-2xs transition hover:bg-neutral-50 hover:border-neutral-300 active:scale-98"
            >
              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                <path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z" />
                <path d="M3 6h18" />
                <path d="M16 10a4 4 0 0 1-8 0" />
              </svg>
              <span>Mon panier</span>
            </Link>
          </motion.div>

          {/* Quick Features Row */}
          <motion.div
            {...anim(0.4)}
            className="flex flex-wrap items-center gap-6 pt-4 text-xs font-semibold text-neutral-600 border-t border-neutral-200/60 w-full"
          >
            <div className="flex items-center gap-2">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" className="text-black">
                <polyline points="20 6 9 17 4 12" />
              </svg>
              <span>Paiement à la livraison</span>
            </div>
            <div className="flex items-center gap-2">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" className="text-black">
                <polyline points="20 6 9 17 4 12" />
              </svg>
              <span>Livraison rapide 2-5 jours</span>
            </div>
            <div className="flex items-center gap-2">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" className="text-black">
                <polyline points="20 6 9 17 4 12" />
              </svg>
              <span>Satisfaction garantie</span>
            </div>
          </motion.div>
        </div>

        {/* 3D Visual Mesh */}
        <div className="flex items-center justify-center">
          <HeroVisual />
        </div>
      </div>
    </section>
  );
}
