"use client";
import dynamic from "next/dynamic";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { motion } from "motion/react";
import { useFx } from "@/lib/shop/fx";

const Hero3D = dynamic(() => import("./Hero3D"), { ssr: false });

function hasWebGL(): boolean {
  try {
    const c = document.createElement("canvas");
    return !!(c.getContext("webgl2") || c.getContext("webgl"));
  } catch { return false; }
}

/** 3D scene when the shop enabled it (and the device supports it); otherwise soft animated color blobs. */
export function HeroVisual() {
  const { effects3d, motion: level, primary, accent } = useFx();
  const ref = useRef<HTMLDivElement>(null);
  const webgl = useSyncExternalStore(() => () => {}, hasWebGL, () => false);
  const [visible, setVisible] = useState(true);

  useEffect(() => { // stop rendering when scrolled out of view (saves battery)
    if (!ref.current) return;
    const io = new IntersectionObserver(([e]) => setVisible(e.isIntersecting), { threshold: 0.05 });
    io.observe(ref.current);
    return () => io.disconnect();
  }, []);

  return (
    <div ref={ref} aria-hidden className="relative aspect-square w-full max-w-md justify-self-center">
      {effects3d && webgl ? (
        <Hero3D primary={primary} accent={accent} active={visible} />
      ) : (
        <>
          <motion.div className="absolute inset-[8%] rounded-full opacity-90 blur-2xl" style={{ background: primary }}
            animate={level === "none" ? undefined : { scale: [1, 1.08, 1], rotate: [0, 12, 0] }}
            transition={{ duration: 9, repeat: Infinity, ease: "easeInOut" }} />
          <motion.div className="absolute bottom-[6%] end-[4%] size-1/3 rounded-full opacity-80 blur-xl" style={{ background: accent }}
            animate={level === "none" ? undefined : { y: [0, -18, 0] }}
            transition={{ duration: 6, repeat: Infinity, ease: "easeInOut" }} />
        </>
      )}
    </div>
  );
}
