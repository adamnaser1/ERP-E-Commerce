"use client";
import { useState, useTransition } from "react";
import { getAttachmentUploadUrlAction } from "@/lib/erp/attachment-actions";

interface AttachmentUploadProps {
  docType: string;
  onUploaded: (filePath: string) => void;
  maxSizeMb?: number;
}

export function AttachmentUpload({
  docType,
  onUploaded,
  maxSizeMb = 10,
}: AttachmentUploadProps) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<boolean>(false);

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    setError(null);
    setSuccess(false);

    // 1. Validate file size
    if (file.size > maxSizeMb * 1024 * 1024) {
      setError(`Le fichier dépasse la taille maximale autorisée de ${maxSizeMb} Mo.`);
      return;
    }

    // 2. Validate MIME type
    const allowed = [
      "application/pdf",
      "image/png",
      "image/jpeg",
      "image/webp",
      "text/csv",
      "application/vnd.ms-excel",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    ];
    if (!allowed.includes(file.type)) {
      setError("Format de fichier non supporté (PDF, PNG, JPG, WebP, CSV uniquement).");
      return;
    }

    start(async () => {
      // 3. Request signed upload URL from server
      const res = await getAttachmentUploadUrlAction(docType, file.name);
      if (!res.ok || !res.signed) {
        setError(res.error || "Impossible d'obtenir l'autorisation de téléversement.");
        return;
      }

      try {
        // 4. Upload file directly to Supabase Storage with signed URL
        const uploadRes = await fetch(res.signed.signedUrl, {
          method: "PUT",
          headers: {
            "Content-Type": file.type,
          },
          body: file,
        });

        if (!uploadRes.ok) {
          setError(`Échec du téléversement HTTP (${uploadRes.status})`);
          return;
        }

        setSuccess(true);
        onUploaded(res.signed.path);
      } catch (err: any) {
        setError(err.message || "Erreur de réseau lors de l'envoi.");
      }
    });
  }

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-3">
        <label className="relative cursor-pointer rounded-xl border border-dashed border-neutral-300 bg-neutral-50 px-4 py-3 text-center hover:bg-neutral-100 transition-colors">
          <span className="text-xs font-semibold text-neutral-700">
            {pending ? "Téléversement…" : "📎 Joindre un document (PDF, Image)"}
          </span>
          <input
            type="file"
            onChange={handleFileChange}
            disabled={pending}
            accept=".pdf,.png,.jpg,.jpeg,.webp,.csv"
            className="hidden"
          />
        </label>
        {success && (
          <span className="text-xs font-semibold text-emerald-600">
            ✓ Document joint
          </span>
        )}
      </div>

      {error && (
        <p className="text-xs text-rose-600 font-medium">{error}</p>
      )}
    </div>
  );
}

