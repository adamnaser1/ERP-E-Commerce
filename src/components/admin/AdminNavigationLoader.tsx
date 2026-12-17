"use client";
import { useEffect, useState } from "react";
import { useLocale } from "next-intl";
import { usePathname, useSearchParams } from "next/navigation";

export function AdminNavigationLoader({
  shopName,
  logoUrl,
}: {
  shopName: string;
  logoUrl?: string | null;
}) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const locale = useLocale();
  const isAr = locale === "ar";
  const isEn = locale === "en";

  const [loadingLabel, setLoadingLabel] = useState<string | null>(null);

  useEffect(() => {
    setLoadingLabel(null);
  }, [pathname, searchParams]);

  useEffect(() => {
    let safetyTimer: ReturnType<typeof setTimeout> | null = null;

    const startLoading = (label?: string) => {
      setLoadingLabel(
        label ||
          (isAr
            ? "جاري تحميل الصفحة…"
            : isEn
              ? "Loading page…"
              : "Chargement de la page…")
      );
      if (safetyTimer) clearTimeout(safetyTimer);
      safetyTimer = setTimeout(() => setLoadingLabel(null), 8000);
    };

    const onCustomStart = (e: Event) => {
      const detail = (e as CustomEvent<{ label?: string }>).detail;
      startLoading(detail?.label);
    };

    const onDocClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const anchor = (e.target as HTMLElement | null)?.closest("a");
      if (!anchor) return;
      const href = anchor.getAttribute("href");
      if (
        !href ||
        href.startsWith("#") ||
        href.startsWith("http") ||
        anchor.getAttribute("target") === "_blank" ||
        anchor.hasAttribute("download")
      ) {
        return;
      }
      const currentFull = window.location.pathname + window.location.search;
      if (href === currentFull || href === window.location.pathname) return;

      const labelAttr = anchor.getAttribute("data-nav-label") || undefined;
      startLoading(labelAttr);
    };

    window.addEventListener("fa:nav-start", onCustomStart);
    document.addEventListener("click", onDocClick, true);
    return () => {
      window.removeEventListener("fa:nav-start", onCustomStart);
      document.removeEventListener("click", onDocClick, true);
      if (safetyTimer) clearTimeout(safetyTimer);
    };
  }, [isAr, isEn]);

  if (!loadingLabel) return null;

  const monogram = shopName.trim().slice(0, 1).toUpperCase() || "S";

  return (
    <>
      <style>{`
        @keyframes faMedallionSpin {
          0%   { transform: rotateY(0deg) scale(1); }
          50%  { transform: rotateY(180deg) scale(1.06); }
          100% { transform: rotateY(360deg) scale(1); }
        }
        @keyframes faOrbitRing {
          0%   { transform: rotateZ(0deg); }
          100% { transform: rotateZ(360deg); }
        }
        @keyframes faShimmerBar {
          0%   { transform: translateX(-100%); }
          100% { transform: translateX(300%); }
        }
      `}</style>

      {/* Top Ultra-Slim Progress Bar */}
      <div className="fixed top-0 inset-x-0 z-[140] h-1 bg-slate-200/50 overflow-hidden pointer-events-none">
        <div
          className="h-full w-1/3 rounded-full bg-gradient-to-r from-primary via-amber-400 to-emerald-400"
          style={{ animation: "faShimmerBar 1.05s ease-in-out infinite" }}
        />
      </div>

      {/* Floating 3D Shop Medallion Loading Toast */}
      <div
        className="fixed top-5 start-1/2 -translate-x-1/2 rtl:translate-x-1/2 z-[140] pointer-events-none animate-fade-in"
        dir={isAr ? "rtl" : "ltr"}
        role="status"
        aria-live="polite"
      >
        <div className="flex items-center gap-3.5 rounded-2xl border border-slate-700/80 bg-slate-950/95 px-5 py-2.5 text-white shadow-2xl backdrop-blur-md">
          {/* 3D Flipping Shop Logo Medallion + Orbital Ring */}
          <div
            className="relative flex size-10 shrink-0 items-center justify-center"
            style={{ perspective: "420px" }}
          >
            {/* Outer Orbital Halo */}
            <span
              className="absolute inset-0 rounded-full border border-dashed border-amber-400/60"
              style={{ animation: "faOrbitRing 3s linear infinite" }}
            />

            {/* 3D Double-Sided Shop Coin */}
            <div
              className="relative size-8 rounded-full"
              style={{
                transformStyle: "preserve-3d",
                animation: "faMedallionSpin 1.8s ease-in-out infinite",
              }}
            >
              {/* Front Face: Shop Logo or Monogram */}
              <div
                className="absolute inset-0 flex items-center justify-center overflow-hidden rounded-full border-2 border-amber-400/80 bg-gradient-to-br from-slate-900 via-primary to-slate-900 shadow-lg"
                style={{ backfaceVisibility: "hidden" }}
              >
                {logoUrl ? (
                  <img src={logoUrl} alt={shopName} className="size-full object-cover" />
                ) : (
                  <span className="font-heading text-sm font-black tracking-tight text-white">
                    {monogram}
                  </span>
                )}
              </div>

              {/* Back Face: Boutique Bag Emblem */}
              <div
                className="absolute inset-0 flex items-center justify-center rounded-full border-2 border-amber-300/80 bg-gradient-to-br from-amber-500 via-amber-400 to-amber-600 text-slate-950 shadow-lg"
                style={{
                  backfaceVisibility: "hidden",
                  transform: "rotateY(180deg)",
                }}
              >
                <span className="text-xs font-black">🛍️</span>
              </div>
            </div>
          </div>

          <div className="flex flex-col">
            <span className="text-[10px] font-bold uppercase tracking-widest text-amber-400">
              {shopName}
            </span>
            <span className="text-xs font-extrabold tracking-tight text-white">
              {loadingLabel}
            </span>
          </div>
        </div>
      </div>
    </>
  );
}
