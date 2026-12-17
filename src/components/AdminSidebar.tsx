"use client";

import { usePathname, useRouter, Link } from "@/i18n/navigation";
import { LocaleSwitcher } from "@/components/LocaleSwitcher";
import { ThemeModeToggle } from "@/components/ThemeModeToggle";
import { useEffect, useMemo, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import type { Role } from "@/lib/admin/session";

interface AdminSidebarProps {
  tenantName: string;
  locales: string[];
  role: Role;
  signOutAction: () => Promise<void>;
  pendingOrdersCount?: number;
  translations?: Record<string, string>;
  children: React.ReactNode;
}

type NavIconName =
  | "dashboard"
  | "orders"
  | "customers"
  | "promotions"
  | "products"
  | "categories"
  | "inventory"
  | "imports"
  | "pos"
  | "sessions"
  | "credit"
  | "purchasing"
  | "treasury"
  | "analytics"
  | "reports"
  | "audit"
  | "customization"
  | "notifications"
  | "automations"
  | "team"
  | "settings"
  | "guide"
  | "account";

function NavIcon({ name, className = "size-4" }: { name: NavIconName; className?: string }) {
  const props = {
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.75,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    className,
  };
  switch (name) {
    case "dashboard":
      return (
        <svg {...props}>
          <rect x="3" y="3" width="7" height="7" rx="1.5" />
          <rect x="14" y="3" width="7" height="7" rx="1.5" />
          <rect x="3" y="14" width="7" height="7" rx="1.5" />
          <rect x="14" y="14" width="7" height="7" rx="1.5" />
        </svg>
      );
    case "orders":
      return (
        <svg {...props}>
          <path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z" />
          <path d="M3 6h18" />
          <path d="M16 10a4 4 0 0 1-8 0" />
        </svg>
      );
    case "customers":
      return (
        <svg {...props}>
          <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
          <circle cx="9" cy="7" r="4" />
          <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
          <path d="M16 3.13a4 4 0 0 1 0 7.75" />
        </svg>
      );
    case "promotions":
      return (
        <svg {...props}>
          <path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z" />
          <circle cx="7" cy="7" r="1.5" />
        </svg>
      );
    case "products":
      return (
        <svg {...props}>
          <path d="m7.5 4.27 9 5.15" />
          <path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z" />
          <path d="m3.3 7 8.7 5 8.7-5" />
          <path d="M12 22V12" />
        </svg>
      );
    case "categories":
      return (
        <svg {...props}>
          <path d="M4 6h16M4 12h16M4 18h10" />
        </svg>
      );
    case "inventory":
      return (
        <svg {...props}>
          <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
          <polyline points="9 22 9 12 15 12 15 22" />
        </svg>
      );
    case "imports":
      return (
        <svg {...props}>
          <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
          <polyline points="7 10 12 15 17 10" />
          <line x1="12" y1="15" x2="12" y2="3" />
        </svg>
      );
    case "pos":
      return (
        <svg {...props}>
          <rect x="2" y="3" width="20" height="14" rx="2" />
          <line x1="8" y1="21" x2="16" y2="21" />
          <line x1="12" y1="17" x2="12" y2="21" />
        </svg>
      );
    case "sessions":
    case "treasury":
      return (
        <svg {...props}>
          <circle cx="12" cy="12" r="9" />
          <path d="M15 9.354a4 4 0 1 0 0 5.292" />
        </svg>
      );
    case "credit":
    case "purchasing":
      return (
        <svg {...props}>
          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
          <polyline points="14 2 14 8 20 8" />
          <line x1="8" y1="13" x2="16" y2="13" />
          <line x1="8" y1="17" x2="13" y2="17" />
        </svg>
      );
    case "analytics":
    case "reports":
      return (
        <svg {...props}>
          <line x1="18" y1="20" x2="18" y2="10" />
          <line x1="12" y1="20" x2="12" y2="4" />
          <line x1="6" y1="20" x2="6" y2="14" />
        </svg>
      );
    case "audit":
      return (
        <svg {...props}>
          <path d="M9 11l3 3L22 4" />
          <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" />
        </svg>
      );
    case "customization":
      return (
        <svg {...props}>
          <circle cx="13.5" cy="6.5" r=".5" fill="currentColor" />
          <circle cx="17.5" cy="10.5" r=".5" fill="currentColor" />
          <circle cx="8.5" cy="7.5" r=".5" fill="currentColor" />
          <circle cx="6.5" cy="12.5" r=".5" fill="currentColor" />
          <path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.926 0 1.648-.746 1.648-1.688 0-.437-.18-.835-.437-1.125-.29-.289-.438-.652-.438-1.125a1.64 1.64 0 0 1 1.668-1.668h1.996c3.051 0 5.555-2.503 5.555-5.554C21.965 6.012 17.461 2 12 2z" />
        </svg>
      );
    case "notifications":
      return (
        <svg {...props}>
          <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
          <path d="M13.73 21a2 2 0 0 1-3.46 0" />
        </svg>
      );
    case "automations":
      return (
        <svg {...props}>
          <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" />
        </svg>
      );
    case "team":
      return (
        <svg {...props}>
          <path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z" />
        </svg>
      );
    case "settings":
      return (
        <svg {...props}>
          <circle cx="12" cy="12" r="3" />
          <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
        </svg>
      );
    case "guide":
      return (
        <svg {...props}>
          <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
          <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" />
        </svg>
      );
    case "account":
    default:
      return (
        <svg {...props}>
          <circle cx="12" cy="8" r="4" />
          <path d="M20 21a8 8 0 1 0-16 0" />
        </svg>
      );
  }
}

export function AdminSidebar({
  tenantName,
  locales,
  role,
  signOutAction,
  pendingOrdersCount = 0,
  children,
}: AdminSidebarProps) {
  const pathname = usePathname();
  const router = useRouter();
  const locale = useLocale();
  const isAr = locale === "ar";
  const isEn = locale === "en";
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [cmdOpen, setCmdOpen] = useState(false);
  const [cmdQuery, setCmdQuery] = useState("");
  const [cmdIdx, setCmdIdx] = useState(0);
  const cmdInputRef = useRef<HTMLInputElement>(null);
  const t = useTranslations("admin.nav");

  const manage = role === "owner" || role === "admin";
  const canManagement = manage || role === "staff";
  const canCatalogue = manage || role === "staff";
  const canPurchasing = manage || role === "accountant";
  const canTreasury = manage || role === "accountant";
  const canReports = manage || role === "accountant";
  const canAnalytics = manage || role === "staff" || role === "accountant";
  const canPos = manage || role === "staff" || role === "cashier";

  const navSections = useMemo(
    () => [
      ...(canManagement
        ? [
            {
              id: "management",
              title: t("managementSection"),
              icon: "dashboard" as NavIconName,
              items: [
                { href: "/admin", label: t("dashboard"), icon: "dashboard" as NavIconName },
                {
                  href: "/admin/orders",
                  label: t("orders"),
                  icon: "orders" as NavIconName,
                  badge: pendingOrdersCount > 0 ? `${pendingOrdersCount}` : undefined,
                },
                { href: "/admin/customers", label: t("customers"), icon: "customers" as NavIconName },
                ...(manage
                  ? [{ href: "/admin/promotions", label: t("promotions"), icon: "promotions" as NavIconName }]
                  : []),
              ],
            },
          ]
        : []),
      ...(canCatalogue
        ? [
            {
              id: "catalog",
              title: t("catalogSection"),
              icon: "products" as NavIconName,
              items: [
                { href: "/admin/products", label: t("products"), icon: "products" as NavIconName },
                { href: "/admin/categories", label: t("categories"), icon: "categories" as NavIconName },
                { href: "/admin/inventory", label: t("inventory"), icon: "inventory" as NavIconName },
                ...(manage
                  ? [{ href: "/admin/imports", label: t("csvImports"), icon: "imports" as NavIconName }]
                  : []),
              ],
            },
          ]
        : []),
      ...(canPos
        ? [
            {
              id: "pos",
              title: t("posSection"),
              icon: "pos" as NavIconName,
              items: [
                { href: "/admin/pos", label: t("posTerminal"), icon: "pos" as NavIconName },
                { href: "/admin/pos/sessions", label: t("posSessions"), icon: "sessions" as NavIconName },
                { href: "/admin/pos/credit", label: t("posCredit"), icon: "credit" as NavIconName },
              ],
            },
          ]
        : []),
      ...(canPurchasing
        ? [
            {
              id: "purchasing",
              title: t("purchasingSection"),
              icon: "purchasing" as NavIconName,
              items: [
                { href: "/admin/purchasing", label: t("purchasingOverview"), icon: "purchasing" as NavIconName },
                { href: "/admin/purchasing/orders", label: t("purchaseOrders"), icon: "orders" as NavIconName },
                { href: "/admin/purchasing/suppliers", label: t("suppliers"), icon: "customers" as NavIconName },
                { href: "/admin/purchasing/invoices", label: t("supplierInvoices"), icon: "credit" as NavIconName },
                { href: "/admin/purchasing/payables", label: t("payables"), icon: "sessions" as NavIconName },
                { href: "/admin/purchasing/suggestions", label: t("suggestions"), icon: "automations" as NavIconName },
                { href: "/admin/purchasing/vat-report", label: t("vatReport"), icon: "reports" as NavIconName },
              ],
            },
          ]
        : []),
      ...(canTreasury
        ? [
            {
              id: "treasury",
              title: t("treasurySection"),
              icon: "treasury" as NavIconName,
              items: [
                { href: "/admin/treasury", label: t("treasuryOverview"), icon: "treasury" as NavIconName },
                { href: "/admin/treasury/expenses", label: t("expenses"), icon: "sessions" as NavIconName },
                { href: "/admin/treasury/couriers", label: t("couriers"), icon: "orders" as NavIconName },
                { href: "/admin/treasury/pnl", label: t("pnl"), icon: "reports" as NavIconName },
              ],
            },
          ]
        : []),
      ...(canAnalytics
        ? [
            {
              id: "analytics",
              title: t("analyticsSection"),
              icon: "analytics" as NavIconName,
              items: [
                { href: "/admin/analytics", label: t("analytics"), icon: "analytics" as NavIconName },
                ...(canReports ? [{ href: "/admin/reports", label: t("reports"), icon: "reports" as NavIconName }] : []),
                ...(manage ? [{ href: "/admin/audit", label: t("audit"), icon: "audit" as NavIconName }] : []),
              ],
            },
          ]
        : []),
      {
        id: "config",
        title: t("configSection"),
        icon: "settings" as NavIconName,
        items: [
          ...(manage
            ? [
                { href: "/admin/customization", label: t("customization"), icon: "customization" as NavIconName },
                { href: "/admin/notifications", label: t("notifications"), icon: "notifications" as NavIconName },
                { href: "/admin/automations", label: t("automations"), icon: "automations" as NavIconName },
              ]
            : []),
          ...(role === "owner"
            ? [
                { href: "/admin/team", label: t("team"), icon: "team" as NavIconName },
                { href: "/admin/settings", label: t("settings"), icon: "settings" as NavIconName },
              ]
            : []),
          { href: "/admin/guide", label: t("guide"), icon: "guide" as NavIconName },
          { href: "/admin/account", label: t("account"), icon: "account" as NavIconName },
        ],
      },
    ],
    [canPos, canManagement, canCatalogue, canPurchasing, canTreasury, canReports, canAnalytics, manage, role, pendingOrdersCount, t]
  );

  const isActive = (href: string) => {
    if (href === "/admin") return pathname === "/admin";
    return pathname.startsWith(href);
  };

  const initialOpenState = useMemo(() => {
    const map: Record<string, boolean> = {};
    for (const sec of navSections) {
      const hasActive = sec.items.some((it) => isActive(it.href));
      map[sec.id] = hasActive || sec.id === "management" || sec.id === "catalog";
    }
    return map;
  }, [navSections, pathname]);

  const [openSections, setOpenSections] = useState<Record<string, boolean>>(initialOpenState);

  const toggleSection = (id: string) => {
    setOpenSections((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const filteredSections = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return navSections;
    return navSections
      .map((sec) => ({
        ...sec,
        items: sec.items.filter(
          (it) => it.label.toLowerCase().includes(q) || it.href.toLowerCase().includes(q)
        ),
      }))
      .filter((sec) => sec.items.length > 0);
  }, [navSections, searchQuery]);

  const allFlatItems = useMemo(
    () =>
      navSections.flatMap((sec) =>
        sec.items.map((it) => ({ ...it, section: sec.title }))
      ),
    [navSections]
  );

  const cmdMatches = useMemo(() => {
    const q = cmdQuery.trim().toLowerCase();
    if (!q) return allFlatItems.slice(0, 10);
    return allFlatItems
      .filter(
        (it) =>
          it.label.toLowerCase().includes(q) ||
          it.section.toLowerCase().includes(q) ||
          it.href.toLowerCase().includes(q)
      )
      .slice(0, 10);
  }, [allFlatItems, cmdQuery]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCmdOpen((v) => !v);
        setCmdQuery("");
        setCmdIdx(0);
      } else if (e.key === "Escape") {
        setCmdOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    if (cmdOpen) {
      setTimeout(() => cmdInputRef.current?.focus(), 20);
    }
  }, [cmdOpen]);

  return (
    <div className="min-h-screen bg-[#F4F7FA] dark:bg-black font-body text-slate-800 dark:text-zinc-100 antialiased selection:bg-[#0F7C7C]/20 selection:text-[#0F7C7C]">
      {mobileOpen && (
        <div
          onClick={() => setMobileOpen(false)}
          className="fixed inset-0 z-40 bg-slate-950/60 backdrop-blur-xs lg:hidden animate-fade-in"
        />
      )}

      {/* Dark Navy Retail ERP Sidebar */}
      <aside
        className={`fixed inset-y-0 start-0 z-50 flex w-68 flex-col bg-[#0B1727] text-slate-300 border-e border-slate-800/80 shadow-xl transition-transform duration-300 ease-in-out lg:translate-x-0 lg:rtl:translate-x-0 print:hidden ${
          mobileOpen ? "translate-x-0" : "max-lg:-translate-x-full max-lg:rtl:translate-x-full"
        }`}
      >
        {/* Brand Header */}
        <div className="flex items-center justify-between px-4 py-4 border-b border-white/[0.07]">
          <Link
            href="/admin"
            onClick={() => setMobileOpen(false)}
            className="flex items-center gap-3 min-w-0 group"
          >
            <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-amber-400/15 text-amber-400 border border-amber-400/25 shadow-xs">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z" />
                <path d="M3 6h18" />
                <path d="M16 10a4 4 0 0 1-8 0" />
              </svg>
            </div>
            <div className="min-w-0">
              <p className="font-heading text-sm font-bold text-white truncate group-hover:text-teal-300 transition-colors">
                {tenantName}
              </p>
              <p className="text-[10px] font-medium text-slate-400 tracking-wide">
                Retail ERP Platform
              </p>
            </div>
          </Link>

          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="lg:hidden text-slate-400 hover:text-white p-1"
            aria-label="Fermer"
          >
            ✕
          </button>
        </div>

        {/* Sidebar quick filter */}
        <div className="px-3.5 pt-3 pb-1" data-tour="sidebar-search">
          <div className="relative">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t("quickSearchPlaceholder")}
              className="w-full rounded-xl border border-white/10 bg-white/[0.05] px-3 py-1.5 ps-8 text-xs text-white placeholder:text-slate-400 focus:border-[#0F7C7C] focus:bg-white/[0.08] focus:outline-none transition"
            />
            <svg
              width="13"
              height="13"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              className="absolute start-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
            >
              <circle cx="11" cy="11" r="7" />
              <line x1="21" y1="21" x2="16.65" y2="16.65" />
            </svg>
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="absolute end-2 top-1/2 -translate-y-1/2 text-[10px] text-slate-400 hover:text-white"
              >
                ✕
              </button>
            )}
          </div>
        </div>

        {/* Collapsible Navigation Sections */}
        <nav className="flex-1 overflow-y-auto px-3 py-3 space-y-2.5 no-scrollbar">
          {filteredSections.map((sec) => {
            const isOpen = searchQuery ? true : Boolean(openSections[sec.id]);
            const hasActiveItem = sec.items.some((it) => isActive(it.href));

            return (
              <div key={sec.id} className="space-y-1" data-tour={`nav-${sec.id}`}>
                <button
                  type="button"
                  onClick={() => toggleSection(sec.id)}
                  className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-[11px] font-bold uppercase tracking-wider transition ${
                    hasActiveItem
                      ? "text-teal-300"
                      : "text-slate-400 hover:text-slate-200 hover:bg-white/[0.04]"
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <NavIcon name={sec.icon} className="size-3.5 opacity-80" />
                    <span>{sec.title}</span>
                  </div>
                  <svg
                    width="12"
                    height="12"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.2"
                    className={`transition-transform duration-200 ${isOpen ? "rotate-180" : ""}`}
                  >
                    <path d="M6 9l6 6 6-6" />
                  </svg>
                </button>

                {isOpen && (
                  <div className="space-y-0.5 ps-1 animate-fade-in">
                    {sec.items.map((item) => {
                      const active = isActive(item.href);
                      return (
                        <Link
                          key={item.href}
                          href={item.href}
                          data-nav-label={
                            isAr
                              ? `جاري فتح : ${item.label}`
                              : isEn
                                ? `Opening: ${item.label}`
                                : `Chargement : ${item.label}…`
                          }
                          onClick={() => setMobileOpen(false)}
                          className={`group flex items-center justify-between rounded-xl px-3 py-2 text-xs font-medium transition-all duration-150 ${
                            active
                              ? "bg-[#0F7C7C] text-white shadow-md shadow-[#0F7C7C]/25 font-semibold"
                              : "text-slate-300 hover:bg-white/[0.06] hover:text-white"
                          }`}
                        >
                          <div className="flex items-center gap-2.5 truncate">
                            <NavIcon
                              name={item.icon}
                              className={`size-4 shrink-0 transition-transform group-hover:scale-105 ${
                                active ? "text-white" : "text-slate-400 group-hover:text-slate-200"
                              }`}
                            />
                            <span className="truncate">{item.label}</span>
                          </div>

                          {item.badge && (
                            <span
                              className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                                active
                                  ? "bg-white/20 text-white"
                                  : "bg-amber-400 text-slate-950"
                              }`}
                            >
                              {item.badge}
                            </span>
                          )}
                        </Link>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </nav>

        {/* Bottom Store Card + Profile Footer */}
        <div className="p-3 border-t border-white/[0.07] space-y-2.5">
          <div className="sm:hidden flex justify-center pb-1">
            <LocaleSwitcher locales={locales} />
          </div>
          <div className="rounded-xl border border-amber-400/25 bg-[#122238] p-3 space-y-2">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-amber-300">
                <span>✦</span>
                <span>{t("onlineStore")}</span>
              </span>
              <span className="size-2 rounded-full bg-emerald-400 animate-pulse" />
            </div>
            <div className="flex items-center gap-2">
              <Link
                href="/"
                target="_blank"
                rel="noreferrer"
                className="flex-1 rounded-lg bg-amber-400 px-2.5 py-1.5 text-center text-[11px] font-bold text-slate-950 hover:bg-amber-300 transition"
              >
                {t("visitStore")} →
              </Link>
              <button
                type="button"
                onClick={() => window.dispatchEvent(new CustomEvent("fa:start-tour"))}
                className="rounded-lg border border-white/15 bg-white/5 px-2.5 py-1.5 text-[11px] font-semibold text-slate-200 hover:bg-white/10 transition"
                title={isAr ? "جولة تعليمية" : isEn ? "Guided Tour" : "Visite guidée"}
              >
                🎓
              </button>
            </div>
          </div>

          <div className="flex items-center justify-between gap-2 px-1 pt-0.5">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-[#0F7C7C] text-xs font-bold text-white">
                {tenantName.slice(0, 1).toUpperCase()}
              </div>
              <div className="min-w-0">
                <p className="text-xs font-bold text-white truncate">{tenantName}</p>
                <p className="text-[10px] uppercase tracking-wider text-slate-400">{role}</p>
              </div>
            </div>
            <form action={signOutAction}>
              <button
                type="submit"
                title={t("signOut")}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-500/15 hover:text-rose-400 transition"
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                  <polyline points="16 17 21 12 16 7" />
                  <line x1="21" y1="12" x2="9" y2="12" />
                </svg>
              </button>
            </form>
          </div>
        </div>
      </aside>

      {/* Main Content Area + Sticky ERP Top Bar */}
      <div className="lg:ps-68 flex flex-col min-h-screen">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-slate-200/80 bg-white/95 px-4 sm:px-8 backdrop-blur-md dark:border-white/10 dark:bg-black/95 print:hidden">
          <div className="flex items-center gap-3 flex-1 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="flex lg:hidden size-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 dark:border-white/15 dark:bg-zinc-900 dark:text-white"
              aria-label="Menu"
            >
              ☰
            </button>

            <button
              type="button"
              onClick={() => { setCmdOpen(true); setCmdQuery(""); setCmdIdx(0); }}
              className="flex w-full max-w-sm items-center justify-between gap-3 rounded-xl border border-slate-200/90 bg-slate-50/80 px-3.5 py-2 text-xs text-slate-500 hover:border-slate-300 hover:bg-slate-100/70 transition dark:border-white/15 dark:bg-zinc-900 dark:text-zinc-400"
            >
              <span className="flex items-center gap-2 truncate">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <circle cx="11" cy="11" r="7" />
                  <line x1="21" y1="21" x2="16.65" y2="16.65" />
                </svg>
                <span className="truncate">
                  {isAr ? "ابحث عن ميزة..." : isEn ? "Search a feature..." : "Rechercher une fonctionnalité..."}
                </span>
              </span>
              <kbd className="hidden sm:inline-block rounded-md border border-slate-200 bg-white px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-500 dark:border-white/15 dark:bg-black dark:text-zinc-400">
                Ctrl + K
              </kbd>
            </button>
          </div>

          <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
            <div className="hidden sm:block" data-tour="language-switcher">
              <LocaleSwitcher locales={locales} />
            </div>

            <ThemeModeToggle variant="icon" />

            <Link
              href="/admin/orders?status=pending"
              className="relative flex size-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 transition dark:border-white/15 dark:bg-zinc-900 dark:text-zinc-200"
              title={t("orders")}
            >
              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
                <path d="M13.73 21a2 2 0 0 1-3.46 0" />
              </svg>
              {pendingOrdersCount > 0 && (
                <span className="absolute -top-1 -end-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-500 px-1 text-[9px] font-bold text-white">
                  {pendingOrdersCount}
                </span>
              )}
            </Link>

            {role !== "cashier" && (
              <button
                type="button"
                onClick={() => window.dispatchEvent(new CustomEvent("fa:toggle-ai"))}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F7C7C] px-3.5 py-2 text-xs font-bold text-white shadow-sm shadow-[#0F7C7C]/25 hover:bg-[#0d6b6b] transition active:scale-97"
              >
                <span>✦</span>
                <span className="hidden sm:inline">Assistant IA</span>
              </button>
            )}
          </div>
        </header>

        <main
          data-tour="main-workspace"
          className="flex-1 px-4 sm:px-8 py-7 max-w-7xl w-full mx-auto print:max-w-none print:p-0"
        >
          {children}
        </main>
      </div>

      {/* Ctrl+K Command Palette Modal */}
      {cmdOpen && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center bg-slate-950/50 pt-24 px-4 backdrop-blur-xs"
          onClick={() => setCmdOpen(false)}
        >
          <div
            className="w-full max-w-lg overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-white/15 dark:bg-zinc-950"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-3 border-b border-slate-100 px-4 py-3 dark:border-white/10">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="text-slate-400">
                <circle cx="11" cy="11" r="7" />
                <line x1="21" y1="21" x2="16.65" y2="16.65" />
              </svg>
              <input
                ref={cmdInputRef}
                value={cmdQuery}
                onChange={(e) => { setCmdQuery(e.target.value); setCmdIdx(0); }}
                onKeyDown={(e) => {
                  if (e.key === "ArrowDown") {
                    e.preventDefault();
                    setCmdIdx((i) => Math.min(i + 1, cmdMatches.length - 1));
                  } else if (e.key === "ArrowUp") {
                    e.preventDefault();
                    setCmdIdx((i) => Math.max(i - 1, 0));
                  } else if (e.key === "Enter" && cmdMatches[cmdIdx]) {
                    e.preventDefault();
                    router.push(cmdMatches[cmdIdx].href);
                    setCmdOpen(false);
                  }
                }}
                placeholder="Aller à une page (Commandes, Produits, Fidélité, Paramètres…)"
                className="w-full bg-transparent text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none dark:text-white"
              />
              <button
                type="button"
                onClick={() => setCmdOpen(false)}
                className="rounded-md border border-slate-200 px-1.5 py-0.5 text-[10px] font-semibold text-slate-400 dark:border-white/15"
              >
                ESC
              </button>
            </div>

            <ul className="max-h-72 overflow-y-auto p-2 space-y-0.5">
              {cmdMatches.map((item, idx) => (
                <li key={item.href}>
                  <button
                    type="button"
                    onClick={() => {
                      router.push(item.href);
                      setCmdOpen(false);
                    }}
                    onMouseEnter={() => setCmdIdx(idx)}
                    className={`flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left text-xs transition ${
                      idx === cmdIdx
                        ? "bg-[#0F7C7C] text-white font-semibold"
                        : "text-slate-700 hover:bg-slate-100 dark:text-zinc-200 dark:hover:bg-white/10"
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <NavIcon name={item.icon} className="size-4" />
                      <span>{item.label}</span>
                    </span>
                    <span className={`text-[10px] ${idx === cmdIdx ? "text-white/80" : "text-slate-400"}`}>
                      {item.section}
                    </span>
                  </button>
                </li>
              ))}
              {cmdMatches.length === 0 && (
                <li className="py-8 text-center text-xs text-slate-400">
                  Aucun résultat pour &quot;{cmdQuery}&quot;
                </li>
              )}
            </ul>
          </div>
        </div>
      )}
    </div>
  );
}
