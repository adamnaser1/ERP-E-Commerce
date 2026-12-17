"use client";

import { useEffect, useState } from "react";
import { useLocale } from "next-intl";

export type ThemeMode = "light" | "dark";

const STORAGE_KEY = "theme-mode";
const EVENT_NAME = "theme-mode-change";

function applyThemeMode(mode: ThemeMode) {
  const root = document.documentElement;
  if (mode === "dark") {
    root.classList.add("dark");
    root.dataset.theme = "dark";
  } else {
    root.classList.remove("dark");
    root.dataset.theme = "light";
  }
  try {
    localStorage.setItem(STORAGE_KEY, mode);
    document.cookie = `${STORAGE_KEY}=${mode}; path=/; max-age=31536000; SameSite=Lax`;
  } catch {
    // Ignore storage errors in restricted contexts
  }
}

export function ThemeModeToggle({
  variant = "pill",
  className = "",
}: {
  variant?: "icon" | "pill";
  className?: string;
}) {
  const locale = useLocale();
  const isAr = locale === "ar";
  const isEn = locale === "en";

  const [mode, setMode] = useState<ThemeMode>("light");
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    const sync = () => {
      const isDark = document.documentElement.classList.contains("dark");
      setMode(isDark ? "dark" : "light");
    };
    sync();
    setMounted(true);

    const onCustom = (e: Event) => {
      const detail = (e as CustomEvent<ThemeMode>).detail;
      if (detail === "dark" || detail === "light") setMode(detail);
      else sync();
    };
    window.addEventListener(EVENT_NAME, onCustom);
    return () => window.removeEventListener(EVENT_NAME, onCustom);
  }, []);

  function toggle() {
    const next: ThemeMode = mode === "dark" ? "light" : "dark";
    applyThemeMode(next);
    setMode(next);
    window.dispatchEvent(new CustomEvent<ThemeMode>(EVENT_NAME, { detail: next }));
  }

  const labelLight = isAr ? "نهار" : isEn ? "Day" : "Jour";
  const labelDark = isAr ? "ليل" : isEn ? "Dark" : "Nuit";
  const ariaLabel =
    mode === "dark"
      ? isAr
        ? "تفعيل الوضع النهاري"
        : isEn
          ? "Switch to Day mode"
          : "Passer en mode jour"
      : isAr
        ? "تفعيل الوضع الليلي"
        : isEn
          ? "Switch to Dark mode"
          : "Passer en mode nuit";

  if (variant === "icon") {
    return (
      <button
        type="button"
        onClick={toggle}
        aria-label={ariaLabel}
        title={ariaLabel}
        className={`relative flex size-8 items-center justify-center rounded-full border border-black/10 bg-black/[0.03] text-black/80 hover:bg-black/[0.08] hover:text-black dark:border-white/15 dark:bg-white/[0.06] dark:text-amber-300 dark:hover:bg-white/15 dark:hover:text-amber-200 transition-all active:scale-95 ${className}`}
      >
        {mounted && mode === "dark" ? (
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
            <circle cx="12" cy="12" r="4" />
            <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" strokeLinecap="round" />
          </svg>
        ) : (
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
            <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        )}
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={ariaLabel}
      title={ariaLabel}
      className={`inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 shadow-2xs hover:bg-slate-100 dark:border-white/15 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:bg-zinc-800 transition-all active:scale-95 ${className}`}
    >
      <span className="flex size-4 items-center justify-center rounded-full bg-amber-100 text-amber-600 dark:bg-indigo-500/20 dark:text-amber-300">
        {mounted && mode === "dark" ? (
          <svg width="11" height="11" viewBox="0 0 24 24" fill="currentColor">
            <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
          </svg>
        ) : (
          <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
            <circle cx="12" cy="12" r="4" />
            <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" strokeLinecap="round" />
          </svg>
        )}
      </span>
      <span>{mounted && mode === "dark" ? labelDark : labelLight}</span>
    </button>
  );
}
