"use client";
import { useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { useFx } from "@/lib/shop/fx";

export function ProductGallery({ images, name }: { images: string[]; name: string }) {
  const { motion: level } = useFx();
  const [i, setI] = useState(0);

  if (images.length === 0) {
    return (
      <div className="grid h-[280px] sm:h-[400px] lg:h-[480px] w-full place-items-center rounded-theme bg-gradient-to-br from-secondary to-surface font-heading text-7xl sm:text-8xl text-primary/30">
        {name.slice(0, 1)}
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-3">
      <div className="relative h-[280px] sm:h-[400px] lg:h-[480px] w-full overflow-hidden rounded-theme bg-surface">
        <AnimatePresence mode="wait" initial={false}>
          <motion.img key={images[i]} src={images[i]} alt={name} decoding="async"
            className="absolute inset-0 size-full object-contain p-2 transition-transform duration-500 hover:scale-104"
            initial={level === "none" ? false : { opacity: 0 }} animate={{ opacity: 1 }} exit={level === "none" ? undefined : { opacity: 0 }}
            transition={{ duration: 0.25 }} />
        </AnimatePresence>
      </div>
      {images.length > 1 && (
        <div className="grid grid-cols-5 gap-2">
          {images.map((src, idx) => (
            <button key={src} type="button" onClick={() => setI(idx)} aria-label={`${name} ${idx + 1}`} aria-current={idx === i}
              className={`aspect-square overflow-hidden rounded-theme border-2 transition ${idx === i ? "border-primary" : "border-transparent opacity-70 hover:opacity-100"}`}>
              <img src={src} alt="" loading="lazy" className="size-full object-cover" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
