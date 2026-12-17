"use client";
import { useState, useEffect } from "react";
import { Link } from "@/i18n/navigation";
import { motion, AnimatePresence, useMotionValue, useSpring, useTransform } from "motion/react";
import type { CustomSlide } from "@/lib/theme";

type Slide = {
  id: string | number;
  badge: string;
  title: string;
  subtitle: string;
  ctaText: string;
  ctaLink: string;
  secondaryText?: string;
  secondaryLink?: string;
  imageUrl?: string;
  tag: string;
};

export function HeroSlider({
  shopName,
  memberDiscount = 5,
  customSlides,
}: {
  shopName: string;
  memberDiscount?: number;
  customSlides?: CustomSlide[];
}) {
  const defaultSlides: Slide[] = [
    {
      id: 1,
      badge: "Nouvelle Collection 2026",
      title: `${shopName} · L'Art du Style`,
      subtitle: "Des pièces raffinées pensées pour votre quotidien, livrées partout en Tunisie.",
      ctaText: "Découvrir la collection",
      ctaLink: "/products",
      secondaryText: "Nouveautés",
      secondaryLink: "/products?sort=new",
      tag: "Édition Limitée",
    },
    {
      id: 2,
      badge: "Privilège Membre",
      title: `−${memberDiscount}% Immédiat sur vos Commandes`,
      subtitle: "Connectez-vous à votre compte client pour activer votre remise permanente et suivre vos livraisons.",
      ctaText: "Créer mon compte",
      ctaLink: "/login",
      secondaryText: "Explorer le catalogue",
      secondaryLink: "/products",
      tag: "Avantage Client",
    },
    {
      id: 3,
      badge: "Livraison Express",
      title: "Paiement à la Livraison en 48h",
      subtitle: "Commandez sans carte bancaire et réglez en espèces à la réception de votre colis.",
      ctaText: "Commander maintenant",
      ctaLink: "/products",
      secondaryText: "Suivre ma commande",
      secondaryLink: "/order-tracking",
      tag: "Partout en Tunisie",
    },
  ];

  const slides: Slide[] =
    customSlides && customSlides.length > 0
      ? customSlides.map((s, idx) => ({
          id: s.id || idx + 1,
          badge: s.badge || "Collection 2026",
          title: s.title || shopName,
          subtitle: s.subtitle || "",
          ctaText: s.ctaText || "Découvrir",
          ctaLink: s.ctaLink || "/products",
          secondaryText: s.secondaryText || undefined,
          secondaryLink: s.secondaryLink || undefined,
          imageUrl: s.imageUrl || undefined,
          tag: s.tag || "Nouveau",
        }))
      : defaultSlides;

  const [current, setCurrent] = useState(0);
  const tiltX = useMotionValue(0);
  const tiltY = useMotionValue(0);
  const rotateX = useSpring(useTransform(tiltY, [-0.5, 0.5], [3, -3]), { stiffness: 180, damping: 24 });
  const rotateY = useSpring(useTransform(tiltX, [-0.5, 0.5], [-3, 3]), { stiffness: 180, damping: 24 });

  useEffect(() => {
    const timer = setInterval(() => {
      setCurrent((prev) => (prev + 1) % slides.length);
    }, 6500);
    return () => clearInterval(timer);
  }, [slides.length]);

  const slide = slides[current];

  return (
    <section className="mx-auto max-w-6xl px-4 sm:px-6 pt-6" style={{ perspective: "1400px" }}>
      <motion.div
        style={{ rotateX, rotateY, transformStyle: "preserve-3d" }}
        onPointerMove={(e) => {
          if (e.pointerType !== "mouse") return;
          const r = e.currentTarget.getBoundingClientRect();
          tiltX.set((e.clientX - r.left) / r.width - 0.5);
          tiltY.set((e.clientY - r.top) / r.height - 0.5);
        }}
        onPointerLeave={() => {
          tiltX.set(0);
          tiltY.set(0);
        }}
        className="relative overflow-hidden rounded-3xl border border-slate-200/90 bg-white/90 backdrop-blur-md dark:border-white/15 dark:bg-black/85 shadow-lg transition-shadow hover:shadow-2xl"
      >
        <AnimatePresence mode="wait">
          <motion.div
            key={slide.id}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.35 }}
            className={`grid items-center gap-8 p-7 sm:p-12 ${
              slide.imageUrl ? "lg:grid-cols-12" : "lg:grid-cols-1 max-w-3xl"
            }`}
          >
            {/* Left Clean Editorial Content */}
            <div className={slide.imageUrl ? "lg:col-span-6 space-y-5" : "space-y-5"}>
              {/* Minimal Pill Tags */}
              <motion.div
                initial={{ opacity: 0, x: -12 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ duration: 0.4, delay: 0.05 }}
                className="flex flex-wrap items-center gap-2"
              >
                <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-zinc-900 px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-slate-800 dark:text-zinc-200">
                  <span className="size-1.5 rounded-full bg-emerald-500" />
                  {slide.badge}
                </span>
                <span className="text-[11px] font-medium uppercase tracking-widest text-slate-400 dark:text-zinc-500">
                  · {slide.tag}
                </span>
              </motion.div>

              {/* Headline */}
              <motion.h1
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.45, delay: 0.12, ease: [0.16, 1, 0.3, 1] }}
                className="font-heading text-3xl sm:text-5xl font-black tracking-tight text-slate-950 dark:text-white leading-[1.1]"
              >
                {slide.title}
              </motion.h1>

              {/* Subtitle */}
              <motion.p
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.45, delay: 0.18, ease: [0.16, 1, 0.3, 1] }}
                className="text-sm sm:text-base text-slate-600 dark:text-zinc-400 leading-relaxed max-w-lg"
              >
                {slide.subtitle}
              </motion.p>

              {/* Animated Starting Buttons */}
              <motion.div
                initial={{ opacity: 0, y: 22 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ type: "spring", stiffness: 240, damping: 20, delay: 0.26 }}
                className="flex flex-wrap items-center gap-3.5 pt-2"
              >
                {/* Primary CTA: Liquid Hover Fill + Spring Lift + Animated Arrow */}
                <motion.div
                  initial={{ scale: 0.92, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={{ type: "spring", stiffness: 300, damping: 18, delay: 0.3 }}
                  whileHover={{ y: -2 }}
                  whileTap={{ scale: 0.96 }}
                >
                  <Link
                    href={slide.ctaLink}
                    className="group relative inline-flex items-center gap-3 overflow-hidden rounded-full bg-slate-950 dark:bg-white px-7 py-3.5 text-xs sm:text-sm font-bold text-white dark:text-black shadow-md transition-shadow hover:shadow-xl"
                  >
                    {/* Hover Fill Layer */}
                    <span
                      aria-hidden
                      className="absolute inset-0 -translate-x-full bg-primary transition-transform duration-300 ease-out group-hover:translate-x-0"
                    />
                    <span className="relative z-10 transition-colors group-hover:text-on-primary">
                      {slide.ctaText}
                    </span>
                    <motion.span
                      aria-hidden
                      animate={{ x: [0, 4, 0] }}
                      transition={{ duration: 1.8, repeat: Infinity, ease: "easeInOut" }}
                      className="relative z-10 inline-block transition-colors group-hover:text-on-primary"
                    >
                      →
                    </motion.span>
                  </Link>
                </motion.div>

                {/* Secondary CTA: Clean Outlined Pill with Border/Lift Animation */}
                {slide.secondaryText && slide.secondaryLink && (
                  <motion.div
                    initial={{ scale: 0.92, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    transition={{ type: "spring", stiffness: 280, damping: 20, delay: 0.38 }}
                    whileHover={{ y: -2 }}
                    whileTap={{ scale: 0.96 }}
                  >
                    <Link
                      href={slide.secondaryLink}
                      className="group inline-flex items-center gap-2 rounded-full border border-slate-300 dark:border-white/25 bg-transparent px-6 py-3.5 text-xs sm:text-sm font-semibold text-slate-800 dark:text-white transition-all duration-200 hover:border-slate-950 hover:bg-slate-50 dark:hover:border-white dark:hover:bg-white/10"
                    >
                      <span>{slide.secondaryText}</span>
                      <span className="inline-block opacity-0 -translate-x-1 transition-all duration-200 group-hover:opacity-100 group-hover:translate-x-0">
                        ↗
                      </span>
                    </Link>
                  </motion.div>
                )}
              </motion.div>
            </div>

            {/* Right Clear Unfiltered Full Photo */}
            {slide.imageUrl && (
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.5, delay: 0.14, ease: [0.16, 1, 0.3, 1] }}
                className="lg:col-span-6 flex items-center justify-center"
              >
                <div className="w-full overflow-hidden rounded-2xl">
                  <img
                    key={slide.imageUrl}
                    src={slide.imageUrl}
                    alt={slide.title}
                    className="w-full h-auto max-h-[440px] object-contain mx-auto rounded-2xl"
                  />
                </div>
              </motion.div>
            )}
          </motion.div>
        </AnimatePresence>

        {/* Clean Minimal Bottom Bar */}
        <div className="flex items-center justify-between border-t border-slate-100 dark:border-white/10 px-7 sm:px-12 py-3">
          <div className="flex items-center gap-2">
            {slides.map((s, idx) => (
              <button
                key={s.id}
                type="button"
                onClick={() => setCurrent(idx)}
                className={`h-1.5 transition-all duration-300 rounded-full ${
                  current === idx
                    ? "w-7 bg-slate-950 dark:bg-white"
                    : "w-1.5 bg-slate-300 dark:bg-white/25 hover:bg-slate-400"
                }`}
                title={`Slide ${idx + 1}`}
              />
            ))}
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setCurrent((prev) => (prev - 1 + slides.length) % slides.length)}
              className="flex size-8 items-center justify-center rounded-full border border-slate-200 dark:border-white/15 text-xs text-slate-700 dark:text-white transition hover:bg-slate-100 dark:hover:bg-white/10 active:scale-95"
              title="Précédent"
            >
              ←
            </button>
            <button
              type="button"
              onClick={() => setCurrent((prev) => (prev + 1) % slides.length)}
              className="flex size-8 items-center justify-center rounded-full border border-slate-200 dark:border-white/15 text-xs text-slate-700 dark:text-white transition hover:bg-slate-100 dark:hover:bg-white/10 active:scale-95"
              title="Suivant"
            >
              →
            </button>
          </div>
        </div>
      </motion.div>
    </section>
  );
}
