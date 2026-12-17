import { Suspense } from "react";
import { getTranslations } from "next-intl/server";
import { requireAdmin } from "@/lib/admin/session";
import { signOutAction } from "../actions";
import { AdminSidebar } from "@/components/AdminSidebar";
import { AdminAIAssistant } from "@/components/admin/AdminAIAssistant";
import { AdminSpotlightTour } from "@/components/admin/AdminSpotlightTour";
import { AdminFeedbackProvider } from "@/components/admin/AdminFeedbackProvider";
import { AdminNavigationLoader } from "@/components/admin/AdminNavigationLoader";

export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  const { tenant, role, supabase } = await requireAdmin();
  const t = await getTranslations("admin.nav");

  // Pending orders badge
  const { count } = await supabase
    .from("orders")
    .select("id", { count: "exact", head: true })
    .eq("tenant_id", tenant.id)
    .eq("status", "pending");

  const translations = {
    dashboard: t("dashboard"),
    orders: t("orders"),
    customers: t("customers"),
    products: t("products"),
    categories: t("categories"),
    promotions: t("promotions"),
    reports: t("reports"),
    audit: t("audit"),
    team: t("team"),
    settings: t("settings"),
    account: t("account"),
    signOut: t("signOut"),
    customization: t.has("customization") ? t("customization") : "Apparence & Thème",
    inventory: t.has("inventory") ? t("inventory") : "Stock & Inventaire",
  };

  return (
    <AdminFeedbackProvider>
      <Suspense fallback={null}>
        <AdminNavigationLoader shopName={tenant.name} logoUrl={tenant.theme?.logo_url ?? null} />
      </Suspense>
      <AdminSidebar
        tenantName={tenant.name}
        locales={tenant.locales}
        role={role}
        signOutAction={signOutAction}
        pendingOrdersCount={count ?? 0}
        translations={translations}
      >
        {children}
      </AdminSidebar>
      {role !== "cashier" && <AdminAIAssistant shopName={tenant.name} />}
      <AdminSpotlightTour role={role} />
    </AdminFeedbackProvider>
  );
}
