import { requireAdmin } from "@/lib/admin/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { listRegisters, getActiveCashSession } from "@/lib/erp/pos";
import { SessionsClient } from "./SessionsClient";

export default async function SessionsPage() {
  const { tenant, userId, role } = await requireAdmin(["owner", "admin", "staff", "cashier"]);

  const registers = await listRegisters(tenant.id);
  const activeSession = await getActiveCashSession(tenant.id);

  const admin = createAdminClient();
  const { data: recent } = await admin
    .from("cash_sessions")
    .select("*, register:registers(name)")
    .eq("tenant_id", tenant.id)
    .order("opened_at", { ascending: false })
    .limit(30);

  const sessions = (recent ?? []).map((s: Record<string, unknown>) => {
    const reg = s.register as { name: string } | null;
    return {
      id: s.id as string,
      tenantId: s.tenant_id as string,
      registerId: s.register_id as string,
      openedBy: s.opened_by as string,
      openedAt: s.opened_at as string,
      openingFloatMillimes: Number(s.opening_float_millimes),
      closedBy: s.closed_by as string | null,
      closedAt: s.closed_at as string | null,
      status: s.status as "open" | "closed",
      expectedCashMillimes: Number(s.expected_cash_millimes),
      countedCashMillimes: Number(s.counted_cash_millimes),
      differenceMillimes: Number(s.difference_millimes),
      denominationCounts: (s.denomination_counts as Record<string, number>) || {},
      notes: s.notes as string | null,
      managerApprovedBy: s.manager_approved_by as string | null,
      registerName: reg?.name ?? "Caisse",
    };
  });

  return (
    <SessionsClient
      tenantId={tenant.id}
      registers={registers}
      activeSession={activeSession}
      recentSessions={sessions}
      currentUser={{ id: userId, role }}
    />
  );
}

