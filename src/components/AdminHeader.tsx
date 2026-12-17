"use client";

import { usePathname } from "@/i18n/navigation";
import { Link } from "@/i18n/navigation";
import { LocaleSwitcher } from "@/components/LocaleSwitcher";
import { useState } from "react";

interface AdminHeaderProps {
  tenantName: string;
  locales: string[];
  role: "owner" | "admin" | "staff";
  signOutAction: () => Promise<void>;
  translations: {
    dashboard: string;
    orders: string;
    customers: string;
    products: string;
    categories: string;
    promotions: string;
    reports: string;
    audit: string;
    team: string;
    settings: string;
    account: string;
    signOut: string;
  };
}

export function AdminHeader({
  tenantName,
  locales,
  role,
  signOutAction,
  translations: t,
}: AdminHeaderProps) {
  const pathname = usePathname();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const manage = role === "owner" || role === "admin";

  const navLinks = [
    { href: "/admin", label: t.dashboard, icon: "📊" },
    { href: "/admin/orders", label: t.orders, icon: "🛍️" },
    { href: "/admin/customers", label: t.customers, icon: "👥" },
    ...(manage
      ? [
          { href: "/admin/products", label: t.products, icon: "📦" },
          { href: "/admin/categories", label: t.categories, icon: "🏷️" },
          { href: "/admin/promotions", label: t.promotions, icon: "🎟️" },
          { href: "/admin/reports", label: t.reports, icon: "📈" },
          { href: "/admin/audit", label: t.audit, icon: "📋" },
        ]
      : []),
    ...(role === "owner"
      ? [
          { href: "/admin/team", label: t.team, icon: "✨" },
          { href: "/admin/settings", label: t.settings, icon: "⚙️" },
        ]
      : []),
  ];

  const isActive = (href: string) => {
    if (href === "/admin") return pathname === "/admin";
    return pathname.startsWith(href);
  };

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/80 backdrop-blur-md shadow-xs print:hidden transition-all duration-300">
      <div className="mx-auto flex max-w-7xl items-center justify-between px-4 sm:px-6 py-3">
        {/* Brand / Logo */}
        <div className="flex items-center gap-3">
          <Link
            href="/admin"
            className="group flex items-center gap-2.5 transition-transform duration-200 active:scale-95"
          >
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-primary to-primary/80 text-white shadow-sm font-bold text-sm tracking-wider">
              {tenantName.slice(0, 1).toUpperCase()}
            </div>
            <div className="flex flex-col">
              <span className="font-heading text-base font-bold tracking-tight text-slate-900 group-hover:text-primary transition-colors">
                {tenantName}
              </span>
              <span className="text-[10px] font-medium uppercase tracking-wider text-slate-400">
                Administration
              </span>
            </div>
          </Link>
        </div>

        {/* Desktop Navigation */}
        <nav className="hidden lg:flex items-center gap-1 overflow-x-auto py-1 px-2">
          {navLinks.map((item) => {
            const active = isActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`relative flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold tracking-tight transition-all duration-200 ${
                  active
                    ? "bg-primary text-white shadow-xs scale-[1.02]"
                    : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                }`}
              >
                <span className="text-sm">{item.icon}</span>
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        {/* Right side controls (Locale, Account, Logout) */}
        <div className="flex items-center gap-2 sm:gap-3">
          <LocaleSwitcher locales={locales} />

          <Link
            href="/admin/account"
            className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 hover:text-slate-900 transition-all active:scale-95 shadow-2xs"
            title={t.account}
          >
            <span>👤</span>
            <span className="hidden sm:inline">{t.account}</span>
          </Link>

          <form action={signOutAction}>
            <button
              type="submit"
              className="flex items-center gap-1.5 rounded-xl border border-rose-200/60 bg-rose-50/80 px-3 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-100/80 transition-all active:scale-95 shadow-2xs"
              title={t.signOut}
            >
              <span>🚪</span>
              <span className="hidden md:inline">{t.signOut}</span>
            </button>
          </form>

          {/* Mobile hamburger toggle */}
          <button
            type="button"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 lg:hidden shadow-xs active:scale-95 transition"
            aria-label="Toggle menu"
          >
            {mobileMenuOpen ? "✕" : "☰"}
          </button>
        </div>
      </div>

      {/* Mobile Drawer Menu */}
      {mobileMenuOpen && (
        <div className="border-t border-slate-200 bg-white px-4 py-3 lg:hidden animate-fade-in shadow-lg">
          <div className="grid grid-cols-2 gap-2">
            {navLinks.map((item) => {
              const active = isActive(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileMenuOpen(false)}
                  className={`flex items-center gap-2 rounded-xl p-2.5 text-xs font-semibold transition ${
                    active
                      ? "bg-primary text-white shadow-xs"
                      : "bg-slate-50 text-slate-700 hover:bg-slate-100"
                  }`}
                >
                  <span className="text-base">{item.icon}</span>
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </div>
        </div>
      )}
    </header>
  );
}

