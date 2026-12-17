"use client";
import { useState, useRef, useEffect } from "react";
import { Link, useRouter, usePathname } from "@/i18n/navigation";
import { useTranslations } from "next-intl";
import { LocaleSwitcher } from "@/components/LocaleSwitcher";
import { ThemeModeToggle } from "@/components/ThemeModeToggle";
import { CartButton } from "./CartButton";
import { useWishlist } from "@/lib/shop/wishlist";
import { logoutCustomer } from "@/app/[locale]/(shop)/auth-actions";

export interface HeaderCategory {
  id: string;
  slug: string;
  name: string;
  parent_id?: string | null;
  image_url?: string | null;
}

export function ShopHeaderClient({
  name,
  logoUrl,
  locales,
  categories,
  customer,
}: {
  name: string;
  logoUrl: string | null;
  locales: string[];
  categories: HeaderCategory[];
  customer: { id: string; fullName: string; phone: string; email: string; loyaltyPoints?: number } | null;
}) {
  const t = useTranslations("shop.nav");
  const router = useRouter();
  const pathname = usePathname();
  const { count: wishlistCount } = useWishlist();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [activeMegaMenu, setActiveMegaMenu] = useState<string | null>(null);
  const [searchResults, setSearchResults] = useState<{ id: string; slug: string; name: string; image: string | null; minPrice: number; inStock: boolean }[]>([]);
  const [searchLoading, setSearchLoading] = useState(false);
  const [activeResultIdx, setActiveResultIdx] = useState(-1);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const timeoutRef = useRef<NodeJS.Timeout | null>(null);
  const searchDebounceRef = useRef<NodeJS.Timeout | null>(null);

  // Group top-level and subcategories
  const topCategories = categories.filter((c) => !c.parent_id);
  const subCategoriesMap = new Map<string, HeaderCategory[]>();
  for (const cat of categories) {
    if (cat.parent_id) {
      const list = subCategoriesMap.get(cat.parent_id) || [];
      list.push(cat);
      subCategoriesMap.set(cat.parent_id, list);
    }
  }

  useEffect(() => {
    if (searchOpen && searchInputRef.current) {
      searchInputRef.current.focus();
    }
  }, [searchOpen]);

  // Predictive search debounce
  useEffect(() => {
    if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current);
    if (!searchQuery.trim() || searchQuery.trim().length < 2) {
      setSearchResults([]);
      setSearchLoading(false);
      return;
    }
    setSearchLoading(true);
    searchDebounceRef.current = setTimeout(async () => {
      try {
        const res = await fetch(`/api/shop/search?q=${encodeURIComponent(searchQuery.trim())}&limit=6`);
        const data = await res.json();
        setSearchResults(data.items ?? []);
      } catch {
        setSearchResults([]);
      } finally {
        setSearchLoading(false);
      }
    }, 250);
    return () => { if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current); };
  }, [searchQuery]);

  // Close menus on page change
  useEffect(() => {
    setMobileMenuOpen(false);
    setSearchOpen(false);
    setActiveMegaMenu(null);
    setSearchResults([]);
    setSearchQuery("");
  }, [pathname]);

  function handleSearchSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (activeResultIdx >= 0 && searchResults[activeResultIdx]) {
      router.push(`/products/${searchResults[activeResultIdx].slug}`);
    } else if (searchQuery.trim()) {
      router.push(`/products?q=${encodeURIComponent(searchQuery.trim())}`);
    }
    setSearchOpen(false);
    setSearchQuery("");
    setSearchResults([]);
    setActiveResultIdx(-1);
  }

  function handleSearchKeyDown(e: React.KeyboardEvent) {
    if (!searchResults.length) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveResultIdx((i) => Math.min(i + 1, searchResults.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveResultIdx((i) => Math.max(i - 1, -1));
    } else if (e.key === "Escape") {
      setSearchResults([]);
      setActiveResultIdx(-1);
    }
  }

  function handleMouseEnter(catId: string) {
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    setActiveMegaMenu(catId);
  }

  function handleMouseLeave() {
    timeoutRef.current = setTimeout(() => {
      setActiveMegaMenu(null);
    }, 120);
  }

  return (
    <>
      <header
        className="sticky top-0 z-40 border-b border-black/[0.08] bg-white/95 backdrop-blur-md transition-all select-none"
        onMouseLeave={handleMouseLeave}
      >
        <div className="mx-auto flex h-16 sm:h-20 max-w-7xl items-center justify-between gap-4 px-4 sm:px-8">
          {/* Left: Mobile menu toggle + Brand Logo */}
          <div className="flex items-center gap-4 sm:gap-6">
            {/* Minimal Mobile Toggle */}
            <button
              type="button"
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="flex md:hidden size-9 items-center justify-center text-black hover:opacity-70 transition-opacity"
              aria-label="Menu"
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.3">
                {mobileMenuOpen ? (
                  <path d="M18 6L6 18M6 6l12 12" strokeLinecap="round" />
                ) : (
                  <>
                    <line x1="3" y1="7" x2="21" y2="7" strokeLinecap="round" />
                    <line x1="3" y1="17" x2="18" y2="17" strokeLinecap="round" />
                  </>
                )}
              </svg>
            </button>

            {/* Haute Couture Brand Typography (Zen style) */}
            <Link href="/" className="group flex items-center gap-2">
              {logoUrl ? (
                <img
                  src={logoUrl}
                  alt={name}
                  className="h-8 sm:h-9 w-auto object-contain transition-transform group-hover:scale-102"
                />
              ) : (
                <span className="font-heading text-lg sm:text-2xl font-black tracking-[0.24em] uppercase text-black">
                  {name}
                </span>
              )}
            </Link>
          </div>

          {/* Center: Zen Tunisia Inspired Clean Uppercase Navigation Bar */}
          <nav className="hidden md:flex items-center gap-6 lg:gap-8">
            <Link
              href="/"
              className={`relative py-5 text-[11px] lg:text-[12px] font-semibold tracking-[0.2em] uppercase transition-colors ${
                pathname === "/" ? "text-black" : "text-black/75 hover:text-black"
              } group`}
            >
              <span>{t("home")}</span>
              <span
                className={`absolute bottom-0 left-0 h-[2px] bg-black transition-all ${
                  pathname === "/" ? "w-full" : "w-0 group-hover:w-full"
                }`}
              />
            </Link>

            {topCategories.map((cat) => {
              const subcats = subCategoriesMap.get(cat.id) || [];
              const hasSubs = subcats.length > 0;
              const isMegaOpen = activeMegaMenu === cat.id;

              return (
                <div
                  key={cat.id}
                  className="relative"
                  onMouseEnter={() => handleMouseEnter(cat.id)}
                >
                  <Link
                    href={`/products?category=${cat.slug}`}
                    className={`relative flex items-center gap-1 py-5 text-[11px] lg:text-[12px] font-semibold tracking-[0.2em] uppercase transition-colors ${
                      isMegaOpen ? "text-black" : "text-black/75 hover:text-black"
                    } group`}
                  >
                    <span>{cat.name}</span>
                    {hasSubs && (
                      <svg
                        width="9"
                        height="9"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        className={`transition-transform duration-200 text-black/50 ${
                          isMegaOpen ? "rotate-180 text-black" : ""
                        }`}
                      >
                        <path d="M6 9l6 6 6-6" strokeLinecap="round" strokeLinejoin="round" />
                      </svg>
                    )}
                    <span
                      className={`absolute bottom-0 left-0 h-[2px] bg-black transition-all ${
                        isMegaOpen ? "w-full" : "w-0 group-hover:w-full"
                      }`}
                    />
                  </Link>
                </div>
              );
            })}

            <Link
              href="/products"
              className={`relative py-5 text-[11px] lg:text-[12px] font-semibold tracking-[0.2em] uppercase transition-colors ${
                pathname === "/products" ? "text-black" : "text-black/75 hover:text-black"
              } group`}
            >
              <span>{t("products")}</span>
              <span
                className={`absolute bottom-0 left-0 h-[2px] bg-black transition-all ${
                  pathname === "/products" ? "w-full" : "w-0 group-hover:w-full"
                }`}
              />
            </Link>
          </nav>

          {/* Right: Minimalist Haute-Couture Actions */}
          <div className="flex items-center gap-3 sm:gap-5 text-black">
            {/* Day / Dark Mode Toggle */}
            <ThemeModeToggle variant="icon" />

            {/* Search Trigger Icon */}
            <button
              type="button"
              onClick={() => setSearchOpen(!searchOpen)}
              className="flex size-8 items-center justify-center text-black/80 hover:text-black transition-colors"
              aria-label="Recherche"
              title="Rechercher"
            >
              <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.3">
                <circle cx="11" cy="11" r="7" />
                <line x1="21" y1="21" x2="16.5" y2="16.5" strokeLinecap="round" />
              </svg>
            </button>

            {/* Customer Connection / Account Status (Zen Tunisia style) */}
            {customer ? (
              <div className="hidden sm:flex items-center gap-2">
                <Link
                  href="/account"
                  className="flex items-center gap-1.5 text-[11px] font-medium tracking-[0.14em] uppercase text-black/90 hover:text-black transition-colors"
                  title="Mon compte"
                >
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.3">
                    <circle cx="12" cy="7" r="4" />
                    <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                  </svg>
                  <span className="font-semibold">{customer.fullName.split(" ")[0]}</span>
                  {(customer.loyaltyPoints ?? 0) > 0 && (
                    <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                      🎁 {customer.loyaltyPoints} pts
                    </span>
                  )}
                </Link>

                <form action={logoutCustomer} className="inline">
                  <button
                    type="submit"
                    className="text-[10px] text-neutral-400 hover:text-black tracking-widest uppercase transition-colors"
                    title="Déconnexion"
                  >
                    (Déconnexion)
                  </button>
                </form>
              </div>
            ) : (
              <Link
                href="/login"
                className="hidden sm:inline-flex items-center gap-1.5 text-[11px] font-medium tracking-[0.14em] uppercase text-black/80 hover:text-black transition-colors"
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.3">
                  <circle cx="12" cy="7" r="4" />
                  <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                </svg>
                <span>Se connecter</span>
              </Link>
            )}

            {/* Minimal Language Switcher */}
            {locales.length > 1 && (
              <div className="hidden lg:block border-s border-black/10 ps-3">
                <LocaleSwitcher locales={locales} />
              </div>
            )}

            {/* Wishlist Link */}
            <Link
              href="/wishlist"
              className="relative flex size-8 items-center justify-center text-black/80 hover:text-rose-600 transition-colors"
              aria-label="Favoris"
              title="Mes favoris"
            >
              <svg width="19" height="19" viewBox="0 0 24 24" fill={wishlistCount > 0 ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.4" className={wishlistCount > 0 ? "text-rose-500" : ""}>
                <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
              </svg>
              {wishlistCount > 0 && (
                <span className="absolute -top-1 -end-1 flex size-4 items-center justify-center rounded-full bg-rose-500 text-[9px] font-bold text-white shadow-xs">
                  {wishlistCount}
                </span>
              )}
            </Link>

            {/* Shopping Bag Icon */}
            <div className="border-s border-black/10 ps-2 sm:ps-3">
              <CartButton />
            </div>
          </div>
        </div>

        {/* Zen Tunisia Style Mega Menu Dropdown */}
        {activeMegaMenu && (
          <div
            className="absolute left-0 right-0 top-full border-b border-black/[0.08] bg-white shadow-xl animate-fade-in z-30"
            onMouseEnter={() => {
              if (timeoutRef.current) clearTimeout(timeoutRef.current);
            }}
            onMouseLeave={handleMouseLeave}
          >
            <div className="mx-auto max-w-7xl px-8 py-8">
              {(() => {
                const activeCat = topCategories.find((c) => c.id === activeMegaMenu);
                if (!activeCat) return null;
                const subs = subCategoriesMap.get(activeCat.id) || [];

                return (
                  <div className="grid grid-cols-1 md:grid-cols-4 gap-8">
                    {/* Column 1: Main Category Overview */}
                    <div className="space-y-4">
                      <p className="text-[12px] font-black uppercase tracking-[0.22em] text-black border-b border-black/10 pb-2">
                        {activeCat.name}
                      </p>
                      <ul className="space-y-2.5">
                        <li>
                          <Link
                            href={`/products?category=${activeCat.slug}`}
                            className="text-[12px] font-semibold uppercase tracking-[0.16em] text-black hover:opacity-60 transition-opacity"
                          >
                            Voir Tout {activeCat.name}
                          </Link>
                        </li>
                        <li>
                          <Link
                            href={`/products?category=${activeCat.slug}&sort=newest`}
                            className="text-[12px] text-neutral-600 uppercase tracking-[0.16em] hover:text-black transition-colors"
                          >
                            Nouveautés
                          </Link>
                        </li>
                        <li>
                          <Link
                            href={`/products?category=${activeCat.slug}&sort=price_asc`}
                            className="text-[12px] text-neutral-600 uppercase tracking-[0.16em] hover:text-black transition-colors"
                          >
                            Sélection Privilège
                          </Link>
                        </li>
                      </ul>
                    </div>

                    {/* Column 2 & 3: Subcategories List */}
                    <div className="md:col-span-2 space-y-4">
                      <p className="text-[12px] font-black uppercase tracking-[0.22em] text-black border-b border-black/10 pb-2">
                        Rayons & Articles
                      </p>
                      {subs.length > 0 ? (
                        <div className="grid grid-cols-2 gap-x-6 gap-y-2.5">
                          {subs.map((sub) => (
                            <Link
                              key={sub.id}
                              href={`/products?category=${sub.slug}`}
                              className="text-[12px] text-neutral-700 hover:text-black uppercase tracking-[0.14em] transition-colors py-0.5"
                            >
                              {sub.name}
                            </Link>
                          ))}
                        </div>
                      ) : (
                        <div className="text-[12px] text-neutral-500 uppercase tracking-widest py-2">
                          Tous les modèles disponibles en boutique
                        </div>
                      )}
                    </div>

                    {/* Column 4: Editorial Photo Card (Inspired by Zen male model panel) */}
                    <div className="flex flex-col items-center justify-center">
                      <div className="relative aspect-[3/4] w-full max-w-[200px] overflow-hidden rounded-sm bg-neutral-100 shadow-sm">
                        {activeCat.image_url ? (
                          <img
                            src={activeCat.image_url}
                            alt={activeCat.name}
                            className="h-full w-full object-cover transition-transform duration-500 hover:scale-105"
                          />
                        ) : (
                          <div className="flex h-full w-full flex-col items-center justify-center p-4 text-center">
                            <span className="font-heading text-xs font-bold uppercase tracking-widest text-neutral-800">
                              {activeCat.name}
                            </span>
                            <span className="text-[10px] uppercase tracking-wider text-neutral-400 mt-1">
                              Collection 2026
                            </span>
                          </div>
                        )}
                        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent p-3 text-center">
                          <Link
                            href={`/products?category=${activeCat.slug}`}
                            className="text-[10px] font-bold uppercase tracking-[0.2em] text-white hover:underline"
                          >
                            Explorer →
                          </Link>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })()}
            </div>
          </div>
        )}

        {/* Minimalist Expandable Search Bar + Predictive Dropdown */}
        {searchOpen && (
          <div className="border-t border-black/[0.08] bg-white dark:bg-background px-4 py-4 sm:px-8 animate-fade-in">
            <div className="mx-auto max-w-2xl relative">
              <form
                onSubmit={handleSearchSubmit}
                className="flex items-center gap-3 border-b border-black dark:border-foreground/30 pb-2"
              >
                {searchLoading ? (
                  <svg className="animate-spin text-black/40" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <circle cx="12" cy="12" r="10" strokeOpacity="0.25" />
                    <path d="M12 2a10 10 0 0 1 10 10" strokeLinecap="round" />
                  </svg>
                ) : (
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.3">
                    <circle cx="11" cy="11" r="7" />
                    <line x1="21" y1="21" x2="16.5" y2="16.5" strokeLinecap="round" />
                  </svg>
                )}
                <input
                  ref={searchInputRef}
                  type="search"
                  value={searchQuery}
                  onChange={(e) => { setSearchQuery(e.target.value); setActiveResultIdx(-1); }}
                  onKeyDown={handleSearchKeyDown}
                  placeholder="Rechercher un produit..."
                  className="w-full bg-transparent text-xs sm:text-sm tracking-wide text-black dark:text-foreground placeholder:text-black/40 dark:placeholder:text-foreground/40 focus:outline-none uppercase"
                  autoComplete="off"
                  aria-autocomplete="list"
                  aria-controls="search-results-list"
                  aria-activedescendant={activeResultIdx >= 0 ? `sr-${activeResultIdx}` : undefined}
                />
                <button
                  type="button"
                  onClick={() => { setSearchOpen(false); setSearchResults([]); setSearchQuery(""); }}
                  className="text-[11px] uppercase tracking-widest text-black/50 dark:text-foreground/50 hover:text-black dark:hover:text-foreground transition-colors shrink-0"
                >
                  Fermer
                </button>
              </form>

              {/* Predictive results dropdown */}
              {searchResults.length > 0 && (
                <ul
                  id="search-results-list"
                  role="listbox"
                  className="absolute inset-x-0 top-full z-50 mt-1 overflow-hidden rounded-b-xl border border-black/10 dark:border-foreground/15 bg-white dark:bg-background shadow-2xl"
                >
                  {searchResults.map((item, idx) => (
                    <li
                      key={item.id}
                      id={`sr-${idx}`}
                      role="option"
                      aria-selected={idx === activeResultIdx}
                    >
                      <button
                        type="button"
                        className={`flex w-full items-center gap-3 px-4 py-3 text-left transition-colors ${idx === activeResultIdx ? "bg-black/5 dark:bg-foreground/10" : "hover:bg-black/[0.03] dark:hover:bg-foreground/5"}`}
                        onClick={() => {
                          router.push(`/products/${item.slug}`);
                          setSearchOpen(false);
                          setSearchResults([]);
                          setSearchQuery("");
                        }}
                        onMouseEnter={() => setActiveResultIdx(idx)}
                      >
                        <div className="size-10 shrink-0 overflow-hidden rounded-md bg-neutral-100 dark:bg-surface">
                          {item.image ? (
                            <img src={item.image} alt="" className="size-full object-cover" />
                          ) : (
                            <div className="size-full flex items-center justify-center text-neutral-300">
                              <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><rect x="3" y="3" width="18" height="18" rx="2" /></svg>
                            </div>
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-semibold uppercase tracking-[0.1em] text-black dark:text-foreground truncate">{item.name}</p>
                          <p className="text-[11px] text-black/50 dark:text-foreground/50 mt-0.5">
                            {(item.minPrice / 1000).toLocaleString("fr-TN", { minimumFractionDigits: 3 })} TND
                            {!item.inStock && <span className="ml-2 text-red-500">Rupture</span>}
                          </p>
                        </div>
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="text-black/30 dark:text-foreground/30 shrink-0">
                          <path d="M9 18l6-6-6-6" strokeLinecap="round" strokeLinejoin="round" />
                        </svg>
                      </button>
                    </li>
                  ))}
                  <li className="border-t border-black/5 dark:border-foreground/10">
                    <button
                      type="button"
                      className="flex w-full items-center justify-center gap-2 px-4 py-2.5 text-[11px] uppercase tracking-widest text-black/50 dark:text-foreground/50 hover:text-black dark:hover:text-foreground transition-colors"
                      onClick={() => {
                        if (searchQuery.trim()) router.push(`/products?q=${encodeURIComponent(searchQuery.trim())}`);
                        setSearchOpen(false);
                        setSearchResults([]);
                      }}
                    >
                      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <circle cx="11" cy="11" r="7" /><line x1="21" y1="21" x2="16.5" y2="16.5" strokeLinecap="round" />
                      </svg>
                      Voir tous les résultats pour « {searchQuery} »
                    </button>
                  </li>
                </ul>
              )}
            </div>
          </div>
        )}
      </header>

      {/* Mobile Luxury Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex md:hidden animate-fade-in">
          <div
            className="fixed inset-0 bg-black/40 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
          />

          <div className="relative flex w-4/5 max-w-xs flex-col bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between pb-5 border-b border-black/10">
              <span className="font-heading font-black tracking-[0.22em] uppercase text-base text-black">
                {name}
              </span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="size-8 flex items-center justify-center text-black"
                aria-label="Fermer"
              >
                ✕
              </button>
            </div>

            <div className="flex flex-col gap-4 py-6 overflow-y-auto">
              <Link
                href="/"
                className="text-xs font-bold tracking-[0.2em] uppercase text-black hover:opacity-60"
              >
                {t("home")}
              </Link>

              {topCategories.map((c) => {
                const subs = subCategoriesMap.get(c.id) || [];
                return (
                  <div key={c.id} className="space-y-2">
                    <Link
                      href={`/products?category=${c.slug}`}
                      className="text-xs font-bold tracking-[0.2em] uppercase text-black hover:opacity-60"
                    >
                      {c.name}
                    </Link>
                    {subs.length > 0 && (
                      <div className="ps-3 flex flex-col gap-2 border-s border-black/10 my-1">
                        {subs.map((s) => (
                          <Link
                            key={s.id}
                            href={`/products?category=${s.slug}`}
                            className="text-[11px] text-neutral-600 uppercase tracking-wider hover:text-black"
                          >
                            {s.name}
                          </Link>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}

              <Link
                href="/products"
                className="text-xs font-bold tracking-[0.2em] uppercase text-black hover:opacity-60"
              >
                {t("products")}
              </Link>

              <Link
                href="/order-tracking"
                className="text-xs font-bold tracking-[0.2em] uppercase text-black hover:opacity-60 flex items-center gap-2"
              >
                <span>📍</span>
                <span>Suivre ma commande</span>
              </Link>

              <Link
                href="/wishlist"
                className="text-xs font-bold tracking-[0.2em] uppercase text-black hover:opacity-60 flex items-center gap-2"
              >
                <span>♥</span>
                <span>Favoris ({wishlistCount})</span>
              </Link>
            </div>

            <div className="mt-auto border-t border-black/10 pt-5 space-y-3">
              <div className="pb-1">
                <LocaleSwitcher locales={locales} />
              </div>
              {customer ? (
                <div className="space-y-2">
                  <Link
                    href="/account"
                    className="flex items-center justify-between text-xs font-bold text-black uppercase tracking-wider"
                  >
                    <span>{customer.fullName}</span>
                    {(customer.loyaltyPoints ?? 0) > 0 && (
                      <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                        🎁 {customer.loyaltyPoints} pts
                      </span>
                    )}
                  </Link>
                  <form action={logoutCustomer}>
                    <button
                      type="submit"
                      className="text-xs text-rose-600 underline font-medium"
                    >
                      Se déconnecter
                    </button>
                  </form>
                </div>
              ) : (
                <Link
                  href="/login"
                  className="flex w-full items-center justify-center rounded-none bg-black py-3 text-xs font-bold uppercase tracking-[0.18em] text-white"
                >
                  Se connecter
                </Link>
              )}

              {locales.length > 1 && (
                <div className="pt-2">
                  <LocaleSwitcher locales={locales} />
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
