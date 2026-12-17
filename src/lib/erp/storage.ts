import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";

const BUCKET_NAME = "attachments";

/**
 * Generate a signed upload URL for a tenant attachment.
 * Path format: `${tenantId}/${docType}/${timestamp}-${safeName}`
 */
export async function createAttachmentSignedUploadUrl(
  tenantId: string,
  docType: string,
  filename: string
): Promise<{ signedUrl: string; path: string; token: string }> {
  const admin = createAdminClient();
  const safeName = filename.replace(/[^a-zA-Z0-9.-]/g, "_");
  const filePath = `${tenantId}/${docType}/${Date.now()}_${safeName}`;

  const { data, error } = await admin.storage
    .from(BUCKET_NAME)
    .createSignedUploadUrl(filePath);

  if (error || !data) {
    throw new Error(`Failed to create upload signed URL: ${error?.message}`);
  }

  return {
    signedUrl: data.signedUrl,
    path: data.path,
    token: data.token,
  };
}

/**
 * Generate a signed download URL for private tenant attachment.
 * Valid for 1 hour (3600 seconds).
 */
export async function getAttachmentSignedDownloadUrl(
  filePath: string,
  expiresInSeconds: number = 3600
): Promise<string> {
  const admin = createAdminClient();
  const { data, error } = await admin.storage
    .from(BUCKET_NAME)
    .createSignedUrl(filePath, expiresInSeconds);

  if (error || !data?.signedUrl) {
    throw new Error(`Failed to create download signed URL: ${error?.message}`);
  }

  return data.signedUrl;
}

/**
 * Delete a private attachment.
 */
export async function deleteAttachment(filePath: string): Promise<boolean> {
  const admin = createAdminClient();
  const { error } = await admin.storage.from(BUCKET_NAME).remove([filePath]);
  return !error;
}

