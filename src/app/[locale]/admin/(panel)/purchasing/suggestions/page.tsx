import { requireAdmin } from "@/lib/admin/session";
import { getReorderSuggestions, listSuppliers } from "@/lib/erp/purchasing";
import { getLocations } from "@/lib/erp/inventory";
import { ReorderSuggestionsClient } from "./ReorderSuggestionsClient";

export default async function ReorderSuggestionsPage() {
  const { tenant } = await requireAdmin(["owner", "admin", "staff"]);

  const [suggestions, suppliers, locations] = await Promise.all([
    getReorderSuggestions(tenant.id),
    listSuppliers(tenant.id),
    getLocations(tenant.id),
  ]);

  return (
    <ReorderSuggestionsClient
      suggestions={suggestions}
      suppliers={suppliers}
      locations={locations}
    />
  );
}

