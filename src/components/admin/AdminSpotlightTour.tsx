"use client";
import { useEffect, useState, useCallback, useMemo } from "react";
import { useLocale } from "next-intl";
import { usePathname } from "@/i18n/navigation";
import type { Role } from "@/lib/admin/session";
import {
  getGlobalTourForRole,
  getPageTourForPath,
  type TourLang,
  type TourStep,
} from "@/lib/admin/tourSteps";

const UI_LABELS: Record<
  TourLang,
  {
    next: string;
    prev: string;
    skip: string;
    finish: string;
    stepOf: string;
    pageTab: string;
    siteTab: string;
  }
> = {
  fr: {
    next: "Suivant →",
    prev: "← Précédent",
    skip: "Passer",
    finish: "Terminer ✓",
    stepOf: "Étape",
    pageTab: "📍 Cette page",
    siteTab: "🗺️ Tout le site",
  },
  ar: {
    next: "التالي →",
    prev: "← السابق",
    skip: "تخطي",
    finish: "إنهاء ✓",
    stepOf: "خطوة",
    pageTab: "📍 هذه الصفحة",
    siteTab: "🗺️ كل الموقع",
  },
  en: {
    next: "Next →",
    prev: "← Back",
    skip: "Skip",
    finish: "Finish ✓",
    stepOf: "Step",
    pageTab: "📍 This page",
    siteTab: "🗺️ Full site",
  },
};

export function AdminSpotlightTour({ role }: { role: Role }) {
  const localeRaw = useLocale();
  const pathname = usePathname();
  const lang: TourLang =
    localeRaw === "ar" ? "ar" : localeRaw === "en" ? "en" : "fr";
  const labels = UI_LABELS[lang];

  const pageTour = useMemo(() => getPageTourForPath(pathname), [pathname]);
  const globalSteps = useMemo(() => getGlobalTourForRole(role), [role]);

  const [mode, setMode] = useState<"page" | "site">("site");
  const [active, setActive] = useState(false);
  const [stepIndex, setStepIndex] = useState(0);
  const [rect, setRect] = useState<{
    top: number;
    left: number;
    width: number;
    height: number;
  } | null>(null);

  const steps: TourStep[] = useMemo(() => {
    if (mode === "page" && pageTour && pageTour.steps.length > 0) {
      return pageTour.steps;
    }
    return globalSteps;
  }, [mode, pageTour, globalSteps]);

  const storageKey = `fa_tour_done_${role}`;

  // Auto-open full site tour on first visit for this role
  useEffect(() => {
    try {
      if (!window.localStorage.getItem(storageKey)) {
        const timer = setTimeout(() => {
          setMode("site");
          setStepIndex(0);
          setActive(true);
        }, 650);
        return () => clearTimeout(timer);
      }
    } catch {
      // ignore
    }
  }, [storageKey]);

  // Listen for manual replay trigger from sidebar button
  useEffect(() => {
    const handler = () => {
      setMode(pageTour ? "page" : "site");
      setStepIndex(0);
      setActive(true);
    };
    window.addEventListener("fa:start-tour", handler);
    return () => window.removeEventListener("fa:start-tour", handler);
  }, [pageTour]);

  // Reset step index if mode switches
  const switchMode = (nextMode: "page" | "site") => {
    setMode(nextMode);
    setStepIndex(0);
  };

  const measureCurrent = useCallback(() => {
    if (!active) return;
    const step = steps[stepIndex];
    if (!step) return;

    const el = document.querySelector(step.selector) as HTMLElement | null;
    if (!el) {
      setRect(null);
      return;
    }

    el.scrollIntoView({ behavior: "smooth", block: "nearest" });
    const r = el.getBoundingClientRect();
    setRect({
      top: r.top - 4,
      left: r.left - 4,
      width: r.width + 8,
      height: r.height + 8,
    });
  }, [active, stepIndex, steps]);

  useEffect(() => {
    measureCurrent();
    window.addEventListener("resize", measureCurrent);
    window.addEventListener("scroll", measureCurrent, true);
    return () => {
      window.removeEventListener("resize", measureCurrent);
      window.removeEventListener("scroll", measureCurrent, true);
    };
  }, [measureCurrent]);

  const closeTour = () => {
    setActive(false);
    try {
      window.localStorage.setItem(storageKey, "1");
    } catch {
      // ignore
    }
  };

  if (!active || !steps[stepIndex]) return null;

  const currentStep = steps[stepIndex];
  const isLast = stepIndex === steps.length - 1;

  const vw = typeof window !== "undefined" ? window.innerWidth : 1200;
  const vh = typeof window !== "undefined" ? window.innerHeight : 800;
  const cardWidth = Math.min(370, vw - 24);

  let cardTop = Math.round(vh / 2 - 130);
  let cardLeft = Math.round(vw / 2 - cardWidth / 2);

  if (rect && rect.width < vw * 0.75) {
    if (rect.left + rect.width + cardWidth + 24 < vw) {
      cardLeft = rect.left + rect.width + 16;
      cardTop = Math.max(16, Math.min(vh - 280, rect.top));
    } else if (rect.left - cardWidth - 24 > 0) {
      cardLeft = rect.left - cardWidth - 16;
      cardTop = Math.max(16, Math.min(vh - 280, rect.top));
    } else if (rect.top + rect.height + 240 < vh) {
      cardTop = rect.top + rect.height + 14;
      cardLeft = Math.max(12, Math.min(vw - cardWidth - 12, rect.left));
    } else {
      cardTop = Math.max(16, rect.top - 240);
      cardLeft = Math.max(12, Math.min(vw - cardWidth - 12, rect.left));
    }
  } else if (rect) {
    // Large main workspace target: anchor cleanly at top-right/center of viewport
    cardTop = 84;
    cardLeft = Math.max(16, Math.min(vw - cardWidth - 24, vw - cardWidth - 32));
  }

  return (
    <div
      className="fixed inset-0 z-[100]"
      dir={lang === "ar" ? "rtl" : "ltr"}
      role="dialog"
      aria-modal="true"
    >
      {!rect && (
        <div
          className="fixed inset-0 bg-slate-950/65 backdrop-blur-[1px]"
          onClick={closeTour}
        />
      )}

      {rect && (
        <div
          className="fixed rounded-2xl ring-2 ring-primary transition-all duration-300 pointer-events-none"
          style={{
            top: rect.top,
            left: rect.left,
            width: rect.width,
            height: rect.height,
            boxShadow: "0 0 0 9999px rgba(15, 23, 42, 0.62)",
          }}
        />
      )}

      <div
        className="fixed z-[101] rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl transition-all duration-300 space-y-3.5"
        style={{
          top: cardTop,
          left: cardLeft,
          width: cardWidth,
        }}
      >
        {/* Mode Switcher: Current Page vs Full Site */}
        <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
          <div className="inline-flex rounded-xl bg-slate-100 p-0.5 text-[11px] font-bold">
            {pageTour && (
              <button
                type="button"
                onClick={() => switchMode("page")}
                className={`rounded-lg px-2.5 py-1 transition ${
                  mode === "page"
                    ? "bg-white text-slate-950 shadow-2xs"
                    : "text-slate-500 hover:text-slate-900"
                }`}
              >
                {labels.pageTab}
              </button>
            )}
            <button
              type="button"
              onClick={() => switchMode("site")}
              className={`rounded-lg px-2.5 py-1 transition ${
                mode === "site"
                  ? "bg-white text-slate-950 shadow-2xs"
                  : "text-slate-500 hover:text-slate-900"
              }`}
            >
              {labels.siteTab}
            </button>
          </div>

          <button
            type="button"
            onClick={closeTour}
            className="text-[11px] font-semibold text-slate-400 hover:text-slate-700 transition"
          >
            {labels.skip} ✕
          </button>
        </div>

        <div className="flex items-center justify-between gap-2">
          <span className="rounded-full bg-primary/10 px-2.5 py-0.5 text-[10px] font-extrabold text-primary">
            {labels.stepOf} {stepIndex + 1} / {steps.length}
            {mode === "page" && pageTour ? ` · ${pageTour.pageName[lang]}` : ""}
          </span>
        </div>

        <div className="space-y-1.5">
          <h3 className="font-heading text-sm font-extrabold text-slate-950">
            {currentStep.title[lang]}
          </h3>
          <p className="text-xs leading-relaxed text-slate-600">
            {currentStep.body[lang]}
          </p>
        </div>

        <div className="flex items-center gap-1">
          {steps.map((_, idx) => (
            <span
              key={idx}
              className={`h-1.5 rounded-full transition-all ${
                idx === stepIndex ? "w-5 bg-primary" : "w-1.5 bg-slate-200"
              }`}
            />
          ))}
        </div>

        <div className="flex items-center justify-between gap-2 pt-1">
          <button
            type="button"
            disabled={stepIndex === 0}
            onClick={() => setStepIndex((i) => Math.max(0, i - 1))}
            className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-40 transition"
          >
            {labels.prev}
          </button>

          {isLast ? (
            <button
              type="button"
              onClick={closeTour}
              className="rounded-xl bg-emerald-600 px-4 py-1.5 text-xs font-bold text-white shadow-sm hover:bg-emerald-700 transition"
            >
              {labels.finish}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setStepIndex((i) => Math.min(steps.length - 1, i + 1))}
              className="rounded-xl bg-slate-950 px-4 py-1.5 text-xs font-bold text-white shadow-sm hover:bg-black transition"
            >
              {labels.next}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
