"use server";
import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/admin/session";
import {
  previewCsvImport,
  executeCsvImport,
  type CsvEntityType,
} from "@/lib/erp/csv-import";
import { logAudit } from "@/lib/audit";

export async function previewCsvAction(formData: FormData) {
  await requireAdmin(["owner", "admin", "staff"]);
  const entityType = formData.get("entityType") as CsvEntityType;
  const file = formData.get("file") as File;

  if (!file) return { ok: false, error: "Fichier manquant." };
  const text = await file.text();

  const preview = await previewCsvImport(entityType, text);
  return { ok: true, preview, rawText: text };
}

export async function executeCsvImportAction(params: {
  entityType: CsvEntityType;
  csvText: string;
}) {
  const { tenant, userId } = await requireAdmin(["owner", "admin"]);
  const { entityType, csvText } = params;

  const result = await executeCsvImport(tenant.id, entityType, csvText);

  await logAudit({
    tenantId: tenant.id,
    actorId: userId,
    action: `csv_import.${entityType}`,
    entity: "csv_imports",
    diff: { imported: result.importedCount, errors: result.errorCount },
  });

  revalidatePath("/admin/products");
  revalidatePath("/admin/customers");
  return { ok: true, result };
}

