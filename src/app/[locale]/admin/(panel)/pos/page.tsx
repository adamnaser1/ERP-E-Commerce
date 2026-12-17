import { requireAdmin } from "@/lib/admin/session";
import {
  getOrCreateDefaultRegister,
  getActiveCashSession,
  getPosCatalog,
  listCustomerCreditBalances,
  listHeldPosTickets,
} from "@/lib/erp/pos";
import { PosTerminalClient } from "./PosTerminalClient";

export default async function PosPage() {
  const { tenant, userId, role } = await requireAdmin(["owner", "admin", "staff", "cashier"]);

  // 1. Get or create default register
  const register = await getOrCreateDefaultRegister(tenant.id);

  // 2. Check for active cash session
  const session = await getActiveCashSession(tenant.id, register.id);

  // 3. Load catalog
  const catalog = await getPosCatalog(tenant.id);

  // 4. Load categories
  const { data: categoriesData } = await (await import("@/lib/supabase/admin"))
    .createAdminClient()
    .from("categories")
    .select("id, slug, name")
    .eq("tenant_id", tenant.id)
    .eq("is_active", true)
    .order("position");

  const categories = (categoriesData ?? []).map((c: Record<string, unknown>) => {
    const n = c.name as Record<string, string> | string;
    const label = typeof n === "object" && n !== null ? n.fr || n.ar || Object.values(n)[0] : String(n);
    return { id: c.id as string, name: label };
  });

  // 5. Load customers for credit/assignment
  const customers = await listCustomerCreditBalances(tenant.id);

  // 6. Load held tickets
  const heldTickets = await listHeldPosTickets(tenant.id, register.id);

  return (
    <div className="-mx-4 sm:-mx-8 lg:-mx-10 -my-8">
      <PosTerminalClient
        tenantId={tenant.id}
        storeName={tenant.name}
        register={register}
        initialSession={session}
        initialCatalog={catalog}
        categories={categories}
        customers={customers}
        initialHeldTickets={heldTickets}
        currentUser={{ id: userId, role }}
      />
    </div>
  );
}

