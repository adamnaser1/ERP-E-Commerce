"use client";
import { useEffect } from "react";
import { motion, useMotionValue, useSpring, useTransform } from "motion/react";
import { useFx } from "@/lib/shop/fx";

/**
 * Ambient 3D background layer for the customer storefront.
 * Renders lightweight GPU-composited CSS-3D geometric sculptures
 * (rotating 3D cube, orbital rings, floating glass prisms) with
 * smooth mouse-driven parallax depth.
 */
export function Ambient3DBackground() {
  const { motion: level } = useFx();
  const mouseX = useMotionValue(0);
  const mouseY = useMotionValue(0);

  const smoothX = useSpring(mouseX, { stiffness: 45, damping: 20 });
  const smoothY = useSpring(mouseY, { stiffness: 45, damping: 20 });

  const layer1X = useTransform(smoothX, [-0.5, 0.5], [-26, 26]);
  const layer1Y = useTransform(smoothY, [-0.5, 0.5], [-18, 18]);
  const layer2X = useTransform(smoothX, [-0.5, 0.5], [34, -34]);
  const layer2Y = useTransform(smoothY, [-0.5, 0.5], [22, -22]);
  const layer3X = useTransform(smoothX, [-0.5, 0.5], [-14, 14]);
  const layer3Y = useTransform(smoothY, [-0.5, 0.5], [16, -16]);

  useEffect(() => {
    if (level === "none") return;
    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      mouseX.set(e.clientX / window.innerWidth - 0.5);
      mouseY.set(e.clientY / window.innerHeight - 0.5);
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    return () => window.removeEventListener("pointermove", onMove);
  }, [level, mouseX, mouseY]);

  if (level === "none") return null;

  return (
    <div
      aria-hidden
      className="pointer-events-none fixed inset-0 -z-10 overflow-hidden select-none"
      style={{ perspective: "1200px" }}
    >
      {/* Subtle 3D Perspective Grid Horizon */}
      <div
        className="absolute inset-x-0 bottom-0 h-[45vh] opacity-[0.045] dark:opacity-[0.09]"
        style={{
          backgroundImage:
            "linear-gradient(to right, currentColor 1px, transparent 1px), linear-gradient(to bottom, currentColor 1px, transparent 1px)",
          backgroundSize: "56px 56px",
          transform: "perspective(600px) rotateX(62deg) scale(1.6)",
          transformOrigin: "bottom center",
          maskImage: "linear-gradient(to top, rgba(0,0,0,1) 0%, transparent 85%)",
          WebkitMaskImage: "linear-gradient(to top, rgba(0,0,0,1) 0%, transparent 85%)",
        }}
      />

      {/* 1. Top-Right Rotating 3D Wireframe Cube */}
      <motion.div
        style={{ x: layer1X, y: layer1Y, transformStyle: "preserve-3d" }}
        className="absolute top-[14%] end-[8%] hidden md:block"
      >
        <motion.div
          animate={{ rotateX: [0, 360], rotateY: [0, 360] }}
          transition={{ duration: 28, repeat: Infinity, ease: "linear" }}
          className="relative size-24"
          style={{ transformStyle: "preserve-3d" }}
        >
          {[
            "translateZ(48px)",
            "rotateY(180deg) translateZ(48px)",
            "rotateY(90deg) translateZ(48px)",
            "rotateY(-90deg) translateZ(48px)",
            "rotateX(90deg) translateZ(48px)",
            "rotateX(-90deg) translateZ(48px)",
          ].map((tf, i) => (
            <div
              key={i}
              className="absolute inset-0 rounded-xl border border-slate-900/10 bg-slate-900/[0.015] backdrop-blur-[1px] dark:border-white/15 dark:bg-white/[0.02]"
              style={{ transform: tf }}
            />
          ))}
        </motion.div>
      </motion.div>

      {/* 2. Mid-Left Dual Orbital 3D Rings */}
      <motion.div
        style={{ x: layer2X, y: layer2Y, transformStyle: "preserve-3d" }}
        className="absolute top-[42%] start-[5%]"
      >
        <div className="relative size-40 sm:size-52" style={{ transformStyle: "preserve-3d" }}>
          <motion.div
            animate={{ rotateZ: 360 }}
            transition={{ duration: 22, repeat: Infinity, ease: "linear" }}
            className="absolute inset-0 rounded-full border border-dashed border-slate-900/15 dark:border-white/15"
            style={{ transform: "rotateX(68deg) rotateY(-18deg)" }}
          />
          <motion.div
            animate={{ rotateZ: -360 }}
            transition={{ duration: 16, repeat: Infinity, ease: "linear" }}
            className="absolute inset-5 rounded-full border border-primary/20 dark:border-primary/35"
            style={{ transform: "rotateX(58deg) rotateY(28deg)" }}
          />
          {/* Floating Core Sphere */}
          <motion.div
            animate={{ y: [-8, 8, -8] }}
            transition={{ duration: 5, repeat: Infinity, ease: "easeInOut" }}
            className="absolute inset-[38%] rounded-full bg-gradient-to-br from-slate-900/10 to-primary/20 backdrop-blur-md border border-white/40 dark:from-white/15 dark:to-primary/30 dark:border-white/20 shadow-lg"
          />
        </div>
      </motion.div>

      {/* 3. Bottom-Right Floating 3D Glass Prism / Diamond */}
      <motion.div
        style={{ x: layer3X, y: layer3Y, transformStyle: "preserve-3d" }}
        className="absolute bottom-[14%] end-[12%]"
      >
        <motion.div
          animate={{
            y: [-12, 12, -12],
            rotateZ: [45, 55, 45],
            rotateX: [18, 32, 18],
            rotateY: [-15, 15, -15],
          }}
          transition={{ duration: 9, repeat: Infinity, ease: "easeInOut" }}
          className="size-20 sm:size-28 rounded-3xl border border-slate-900/10 bg-gradient-to-br from-white/50 to-slate-200/30 backdrop-blur-md shadow-xl dark:border-white/15 dark:from-white/10 dark:to-white/[0.02]"
        />
      </motion.div>

      {/* 4. Top-Left Small Floating Accent Cube */}
      <motion.div
        style={{ x: layer2X, y: layer1Y, transformStyle: "preserve-3d" }}
        className="absolute top-[18%] start-[18%] hidden lg:block"
      >
        <motion.div
          animate={{
            y: [6, -10, 6],
            rotateX: [20, 200, 20],
            rotateY: [0, 180, 360],
          }}
          transition={{ duration: 18, repeat: Infinity, ease: "easeInOut" }}
          className="size-10 rounded-xl border border-amber-500/25 bg-amber-400/[0.06] dark:border-amber-400/25 dark:bg-amber-400/10"
        />
      </motion.div>

      {/* 5. Soft Ambient Light Orbs */}
      <motion.div
        style={{ x: layer1X, y: layer2Y }}
        className="absolute -top-32 start-1/3 size-[28rem] rounded-full bg-primary/[0.04] blur-3xl dark:bg-primary/[0.08]"
      />
      <motion.div
        style={{ x: layer2X, y: layer1Y }}
        className="absolute bottom-0 end-1/4 size-[24rem] rounded-full bg-amber-400/[0.04] blur-3xl dark:bg-amber-400/[0.06]"
      />
    </div>
  );
}
