import { requireAdmin } from "@/lib/admin/session";
import { GuideClient } from "./GuideClient";

export default async function AdminGuidePage() {
  const { role, tenant } = await requireAdmin();
  return <GuideClient role={role} shopName={tenant.name} />;
}
