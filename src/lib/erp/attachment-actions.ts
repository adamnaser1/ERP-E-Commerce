"use server";
import { requireAdmin } from "@/lib/admin/session";
import { createAttachmentSignedUploadUrl } from "@/lib/erp/storage";

export async function getAttachmentUploadUrlAction(docType: string, filename: string) {
  const { tenant } = await requireAdmin(["owner", "admin", "staff", "cashier"]);
  try {
    const signed = await createAttachmentSignedUploadUrl(tenant.id, docType, filename);
    return { ok: true, signed };
  } catch (err: any) {
    return { ok: false, error: err.message || "Failed to create signed upload URL" };
  }
}

