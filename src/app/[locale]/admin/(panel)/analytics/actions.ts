"use server";
import { requireAdmin } from "@/lib/admin/session";
import { requireFeature } from "@/lib/features";
import { fetchAnalyticsData } from "@/lib/analytics/server";
import type { DateRangePreset } from "@/lib/analytics/types";

export async function getAnalyticsAction(preset: DateRangePreset = "30d") {
  const { tenant } = await requireAdmin(["owner", "admin", "accountant", "staff"]);

  // Enforce feature flag check for the paid add-on
  await requireFeature(tenant.id, "analytics");

  try {
    const data = await fetchAnalyticsData(tenant.id, preset);
    return { ok: true as const, data };
  } catch (err) {
    console.error("Failed to load analytics data:", err);
    return { ok: false as const, error: "failed" };
  }
}
