import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";

export type DocumentType =
  | "invoice"         // Legal customer invoice (FAC-YYYY-0001)
  | "credit_note"     // Legal credit note (AV-YYYY-0001)
  | "purchase_order"  // Internal supplier purchase order (BC-0001)
  | "pos_session"     // POS cash register session (SES-0001)
  | "inventory_adj";  // Stock adjustment (ADJ-0001)

const DEFAULT_PREFIXES: Record<DocumentType, string> = {
  invoice: "FAC",
  credit_note: "AV",
  purchase_order: "BC",
  pos_session: "SES",
  inventory_adj: "ADJ",
};

/**
 * Atomically generates the next sequential number for a tenant document.
 * Gap-free guaranteed via PostgreSQL row-level locks on the sequence row.
 */
export async function getNextDocumentNumber(
  tenantId: string,
  docType: DocumentType,
  customPrefix?: string,
  padLength: number = 4
): Promise<string> {
  const prefix = customPrefix ?? DEFAULT_PREFIXES[docType] ?? "";
  const admin = createAdminClient();

  const { data, error } = await admin.rpc("next_document_number", {
    p_tenant: tenantId,
    p_doc_type: docType,
    p_prefix: prefix,
    p_pad_length: padLength,
  });

  if (error || !data) {
    throw new Error(`Failed to generate sequence for ${docType}: ${error?.message}`);
  }

  return data as string;
}

