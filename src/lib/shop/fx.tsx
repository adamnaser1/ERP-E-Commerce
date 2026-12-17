"use client";
import { createContext, useContext, useEffect, useState } from "react";
import type { ThemeFx } from "@/lib/theme";

const FxContext = createContext<ThemeFx>({ motion: "subtle", effects3d: false, primary: "#1F3A5F", accent: "#C8553D", secondary: "#E8DCC8" });

/** The shop's animation level, but ALWAYS "none" for visitors who asked their device to reduce motion. */
export function FxProvider({ value, children }: { value: ThemeFx; children: React.ReactNode }) {
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReduced(mq.matches);
    const handler = (e: MediaQueryListEvent) => setReduced(e.matches);
    mq.addEventListener("change", handler);
    return () => mq.removeEventListener("change", handler);
  }, []);

  const effective: ThemeFx = reduced ? { ...value, motion: "none", effects3d: false } : value;
  return <FxContext.Provider value={effective}>{children}</FxContext.Provider>;
}
export const useFx = () => useContext(FxContext);
