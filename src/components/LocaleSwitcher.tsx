"use client";
import React, { useState, useRef, useEffect } from "react";
import { useLocale } from "next-intl";
import { usePathname, useRouter } from "@/i18n/navigation";
import { SUPPORTED_LOCALES, getLocaleMeta } from "@/lib/locales";

export function LocaleSwitcher({
  locales,
  variant = "pills",
}: {
  locales: string[];
  variant?: "pills" | "dropdown";
}) {
  const current = useLocale();
  const pathname = usePathname();
  const router = useRouter();
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setDropdownOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const switchLocale = (newLocale: string) => {
    setDropdownOpen(false);
    router.replace(pathname, { locale: newLocale });
  };

  if (variant === "dropdown") {
    const curConfig = getLocaleMeta(current);

    return (
      <div ref={dropdownRef} className="relative inline-block text-left">
        <button
          type="button"
          onClick={() => setDropdownOpen(!dropdownOpen)}
          className="inline-flex items-center gap-1.5 rounded-full border border-black/15 bg-white/80 px-3 py-1 text-xs font-semibold tracking-wider text-slate-800 shadow-2xs backdrop-blur-sm transition hover:border-black/30 hover:bg-white"
          aria-expanded={dropdownOpen}
        >
          <span>{curConfig.flag}</span>
          <span>{curConfig.nativeName}</span>
          <svg
            width="12"
            height="12"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            className={`transition-transform duration-200 ${dropdownOpen ? "rotate-180" : ""}`}
          >
            <path d="M6 9l6 6 6-6" />
          </svg>
        </button>

        {dropdownOpen && (
          <div className="absolute end-0 mt-2 w-36 origin-top-right rounded-2xl border border-black/10 bg-white p-1.5 shadow-xl ring-1 ring-black/5 z-50">
            {locales.map((l) => {
              const cfg = getLocaleMeta(l);
              const isSelected = l === current;
              return (
                <button
                  key={l}
                  type="button"
                  onClick={() => switchLocale(l)}
                  className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-xs font-medium transition ${
                    isSelected
                      ? "bg-black text-white font-bold"
                      : "text-slate-700 hover:bg-slate-100"
                  }`}
                >
                  <span className="flex items-center gap-2">
                    <span>{cfg.flag}</span>
                    <span>{cfg.nativeName}</span>
                  </span>
                  {isSelected && <span className="text-[10px]">✓</span>}
                </button>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  // Default "pills" variant with full native labels
  return (
    <div className="inline-flex items-center gap-1 rounded-full border border-black/10 bg-white/90 p-0.5 shadow-2xs select-none">
      {locales.map((l) => {
        const cfg = getLocaleMeta(l);
        const isSelected = l === current;
        return (
          <button
            key={l}
            type="button"
            onClick={() => switchLocale(l)}
            aria-current={isSelected}
            title={cfg.name}
            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold tracking-wider transition-all duration-200 ${
              isSelected
                ? "bg-slate-900 text-white shadow-xs"
                : "text-slate-600 hover:text-black hover:bg-slate-100"
            }`}
          >
            <span className="text-xs">{cfg.flag}</span>
            <span>{cfg.nativeName}</span>
          </button>
        );
      })}
    </div>
  );
}
