"use client";

import { useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";

const ACCEPTED_TYPES: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/avif": "avif",
  "image/svg+xml": "svg",
  "image/x-icon": "ico",
  "image/vnd.microsoft.icon": "ico",
};

const MAX_BYTES = 5 * 1024 * 1024; // 5 MB

interface SingleImageUploadProps {
  tenantId: string;
  value: string | null | undefined;
  onChange: (url: string) => void;
  label?: string;
  folder?: string;
  aspect?: "square" | "video" | "banner" | "icon";
  placeholderText?: string;
}

export function SingleImageUpload({
  tenantId,
  value,
  onChange,
  label,
  folder = "uploads",
  aspect = "video",
  placeholderText = "Téléverser ou coller une URL d'image",
}: SingleImageUploadProps) {
  const [supabase] = useState(() => createClient());
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [urlInput, setUrlInput] = useState(value || "");
  const [showUrlField, setShowUrlField] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  async function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);

    const ext = ACCEPTED_TYPES[file.type];
    if (!ext) {
      setError("Format non supporté (JPEG, PNG, WebP, AVIF, SVG acceptés).");
      return;
    }
    if (file.size > MAX_BYTES) {
      setError("L'image ne doit pas dépasser 5 Mo.");
      return;
    }

    try {
      setUploading(true);
      const filename = `${folder}/${crypto.randomUUID()}.${ext}`;
      const path = `${tenantId}/${filename}`;

      const { error: upErr } = await supabase.storage
        .from("product-images")
        .upload(path, file, {
          contentType: file.type,
          cacheControl: "31536000",
          upsert: true,
        });

      if (upErr) {
        console.error("Upload error:", upErr);
        setError("Erreur lors de l'envoi de l'image.");
        return;
      }

      const { data } = supabase.storage.from("product-images").getPublicUrl(path);
      onChange(data.publicUrl);
      setUrlInput(data.publicUrl);
    } catch (err) {
      console.error(err);
      setError("Une erreur inattendue est survenue.");
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  const aspectClass =
    aspect === "icon"
      ? "h-14 w-14 rounded-2xl"
      : aspect === "square"
      ? "aspect-square w-32 rounded-2xl"
      : aspect === "banner"
      ? "h-36 w-full rounded-2xl"
      : "aspect-video w-full max-w-sm rounded-2xl";

  return (
    <div className="flex flex-col gap-2.5">
      {label && <span className="text-xs font-bold text-slate-700">{label}</span>}

      <div className="flex flex-wrap items-start gap-3">
        {/* Preview Container */}
        {value ? (
          <div className="group relative overflow-hidden border border-slate-200/90 bg-slate-900 shadow-sm transition hover:shadow-md">
            <img
              src={value}
              alt="Aperçu"
              className={`${aspectClass} object-cover`}
              onError={() => setError("Impossible de charger l'aperçu de l'image.")}
            />
            <div className="absolute inset-0 flex items-center justify-center gap-2 bg-slate-950/60 opacity-0 backdrop-blur-xs transition group-hover:opacity-100">
              <button
                type="button"
                onClick={() => inputRef.current?.click()}
                className="rounded-lg bg-white/90 px-2.5 py-1 text-xs font-semibold text-slate-900 shadow hover:bg-white"
              >
                Changer
              </button>
              <button
                type="button"
                onClick={() => {
                  onChange("");
                  setUrlInput("");
                }}
                className="rounded-lg bg-rose-600 px-2.5 py-1 text-xs font-semibold text-white shadow hover:bg-rose-500"
              >
                ✕
              </button>
            </div>
          </div>
        ) : (
          <div
            onClick={() => inputRef.current?.click()}
            className={`${aspectClass} flex cursor-pointer flex-col items-center justify-center gap-2 border-2 border-dashed border-slate-300 bg-slate-50/60 p-4 text-center transition hover:border-primary/60 hover:bg-slate-50`}
          >
            <div className="flex size-9 items-center justify-center rounded-xl bg-white text-slate-600 shadow-xs">
              📸
            </div>
            <div className="text-[11px] font-medium text-slate-500">
              {uploading ? (
                <span className="font-semibold text-primary animate-pulse">Téléversement...</span>
              ) : (
                placeholderText
              )}
            </div>
          </div>
        )}

        {/* Action Controls */}
        <div className="flex flex-col gap-2 self-center">
          <input
            ref={inputRef}
            type="file"
            accept={Object.keys(ACCEPTED_TYPES).join(",")}
            className="hidden"
            onChange={handleFile}
          />
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={uploading}
              onClick={() => inputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-2xs hover:bg-slate-50 active:scale-95 disabled:opacity-60"
            >
              <span>📁</span>
              <span>{uploading ? "Envoi en cours..." : "Choisir un fichier"}</span>
            </button>
            <button
              type="button"
              onClick={() => setShowUrlField(!showUrlField)}
              className="text-xs text-slate-500 underline hover:text-slate-800"
            >
              {showUrlField ? "Masquer URL" : "Lien URL"}
            </button>
          </div>

          {showUrlField && (
            <div className="flex items-center gap-1.5">
              <input
                type="url"
                value={urlInput}
                onChange={(e) => setUrlInput(e.target.value)}
                placeholder="https://.../image.jpg"
                className="w-64 rounded-xl border border-slate-200 bg-white px-2.5 py-1 text-xs text-slate-800 shadow-2xs focus:border-primary focus:outline-none"
              />
              <button
                type="button"
                onClick={() => onChange(urlInput.trim())}
                className="rounded-xl bg-slate-900 px-3 py-1 text-xs font-bold text-white hover:bg-slate-800"
              >
                OK
              </button>
            </div>
          )}
        </div>
      </div>

      {error && <p className="text-xs text-rose-600">{error}</p>}
    </div>
  );
}

