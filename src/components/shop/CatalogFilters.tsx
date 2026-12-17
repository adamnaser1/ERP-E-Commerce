"use client";
import { useState, useTransition } from "react";
import { useRouter, usePathname, useSearchParams } from "next/navigation";

type FilterState = {
  minPrice: string;
  maxPrice: string;
  inStock: boolean;
};

export function CatalogFilters({
  initialMin,
  initialMax,
  initialInStock,
}: {
  initialMin?: string;
  initialMax?: string;
  initialInStock?: boolean;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [isPending, startTransition] = useTransition();

  const [open, setOpen] = useState(false);
  const [filters, setFilters] = useState<FilterState>({
    minPrice: initialMin ?? "",
    maxPrice: initialMax ?? "",
    inStock: initialInStock ?? false,
  });

  const hasActiveFilters =
    !!filters.minPrice || !!filters.maxPrice || filters.inStock;

  function applyFilters(newFilters: FilterState) {
    const params = new URLSearchParams(searchParams.toString());
    // Reset to page 1 on filter change
    params.delete("page");

    if (newFilters.minPrice) params.set("minPrice", newFilters.minPrice);
    else params.delete("minPrice");

    if (newFilters.maxPrice) params.set("maxPrice", newFilters.maxPrice);
    else params.delete("maxPrice");

    if (newFilters.inStock) params.set("inStock", "1");
    else params.delete("inStock");

    startTransition(() => {
      router.replace(`${pathname}?${params.toString()}`);
    });
  }

  function clearFilters() {
    const f: FilterState = { minPrice: "", maxPrice: "", inStock: false };
    setFilters(f);
    applyFilters(f);
  }

  return (
    <div className="relative">
      {/* Filter toggle button */}
      <button
        onClick={() => setOpen(!open)}
        className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold transition-all shadow-2xs ${
          hasActiveFilters
            ? "border-primary bg-primary/5 text-primary"
            : "border-slate-200 bg-white text-slate-700 hover:border-slate-300"
        } ${isPending ? "opacity-60" : ""}`}
      >
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3" />
        </svg>
        Filtres
        {hasActiveFilters && (
          <span className="flex size-4 items-center justify-center rounded-full bg-primary text-[9px] font-bold text-on-primary">
            {[filters.minPrice, filters.maxPrice, filters.inStock].filter(Boolean).length}
          </span>
        )}
        <svg
          width="10"
          height="10"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
          className={`transition-transform duration-200 ${open ? "rotate-180" : ""}`}
        >
          <path d="M6 9l6 6 6-6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>

      {/* Dropdown panel */}
      {open && (
        <div className="absolute start-0 top-full z-30 mt-2 w-72 rounded-2xl border border-slate-200 bg-white p-5 shadow-xl animate-fade-in dark:bg-background dark:border-foreground/15">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-xs font-bold uppercase tracking-widest text-slate-700 dark:text-foreground">Filtres</h3>
            {hasActiveFilters && (
              <button
                onClick={clearFilters}
                className="text-[11px] text-primary hover:underline font-medium"
              >
                Tout effacer
              </button>
            )}
          </div>

          {/* Price range */}
          <div className="mb-4">
            <p className="mb-2 text-[11px] font-semibold uppercase tracking-widest text-slate-500 dark:text-foreground/50">
              Prix (TND)
            </p>
            <div className="flex items-center gap-2">
              <input
                type="number"
                min="0"
                step="1"
                placeholder="Min"
                value={filters.minPrice}
                onChange={(e) => setFilters((f) => ({ ...f, minPrice: e.target.value }))}
                className="w-full rounded-lg border border-slate-200 dark:border-foreground/15 bg-slate-50 dark:bg-surface px-2.5 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-primary/30"
              />
              <span className="text-slate-400 text-xs">–</span>
              <input
                type="number"
                min="0"
                step="1"
                placeholder="Max"
                value={filters.maxPrice}
                onChange={(e) => setFilters((f) => ({ ...f, maxPrice: e.target.value }))}
                className="w-full rounded-lg border border-slate-200 dark:border-foreground/15 bg-slate-50 dark:bg-surface px-2.5 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-primary/30"
              />
            </div>
          </div>

          {/* In stock toggle */}
          <label className="mb-5 flex cursor-pointer items-center justify-between rounded-xl border border-slate-100 dark:border-foreground/10 bg-slate-50 dark:bg-surface px-3 py-2.5">
            <span className="text-xs font-medium text-slate-700 dark:text-foreground">En stock uniquement</span>
            <div
              onClick={() => setFilters((f) => ({ ...f, inStock: !f.inStock }))}
              className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors ${
                filters.inStock ? "bg-primary" : "bg-slate-200 dark:bg-foreground/20"
              }`}
            >
              <span
                className={`inline-block h-3.5 w-3.5 rounded-full bg-white shadow transition-transform ${
                  filters.inStock ? "translate-x-4" : "translate-x-0.5"
                }`}
              />
            </div>
          </label>

          {/* Apply button */}
          <button
            onClick={() => { applyFilters(filters); setOpen(false); }}
            disabled={isPending}
            className="w-full rounded-xl bg-primary py-2.5 text-xs font-bold text-on-primary shadow-md transition hover:opacity-90 disabled:opacity-60"
          >
            {isPending ? "Chargement…" : "Appliquer les filtres"}
          </button>
        </div>
      )}
    </div>
  );
}
