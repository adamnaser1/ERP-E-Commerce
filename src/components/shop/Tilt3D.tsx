"use client";
import { motion, useMotionValue, useSpring, useTransform } from "motion/react";
import { useState } from "react";
import { useFx } from "@/lib/shop/fx";

/**
 * Luxury 3D interactive physics tilt with dynamic specular glare.
 * Responds fluidly to mouse movement with spring physics.
 */
export function Tilt3D({ children, className }: { children: React.ReactNode; className?: string }) {
  const { motion: level } = useFx();
  const [isHovered, setIsHovered] = useState(false);

  const x = useMotionValue(0);
  const y = useMotionValue(0);

  // Smooth springs for rotation
  const maxAngle = level === "rich" ? 10 : 6;
  const rotateX = useSpring(useTransform(y, [-0.5, 0.5], [maxAngle, -maxAngle]), { stiffness: 260, damping: 24 });
  const rotateY = useSpring(useTransform(x, [-0.5, 0.5], [-maxAngle, maxAngle]), { stiffness: 260, damping: 24 });

  // Dynamic light glare position
  const glareX = useTransform(x, [-0.5, 0.5], ["0%", "100%"]);
  const glareY = useTransform(y, [-0.5, 0.5], ["0%", "100%"]);

  if (level === "none") return <div className={className}>{children}</div>;

  return (
    <motion.div
      className={`relative perspective-1000 ${className || ""}`}
      style={{
        rotateX,
        rotateY,
        transformStyle: "preserve-3d",
      }}
      whileHover={{ scale: 1.018, y: -4 }}
      transition={{ duration: 0.25, ease: "easeOut" }}
      onPointerEnter={() => setIsHovered(true)}
      onPointerMove={(e) => {
        if (e.pointerType !== "mouse") return;
        const rect = e.currentTarget.getBoundingClientRect();
        x.set((e.clientX - rect.left) / rect.width - 0.5);
        y.set((e.clientY - rect.top) / rect.height - 0.5);
      }}
      onPointerLeave={() => {
        x.set(0);
        y.set(0);
        setIsHovered(false);
      }}
    >
      {children}

      {/* Elegant glass specular reflection */}
      <motion.div
        aria-hidden
        className="pointer-events-none absolute inset-0 z-30 rounded-2xl opacity-0 transition-opacity duration-300"
        style={{
          opacity: isHovered ? 0.45 : 0,
          background: `radial-gradient(circle 280px at ${glareX} ${glareY}, rgba(255,255,255,0.35), transparent 70%)`,
        }}
      />
    </motion.div>
  );
}
