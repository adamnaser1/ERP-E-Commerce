import "server-only";
import { requireAdmin } from "@/lib/admin/session";
import { ImportsClient } from "./ImportsClient";

export default async function AdminImportsPage() {
  await requireAdmin(["owner", "admin", "staff"]);
  return <ImportsClient />;
}

