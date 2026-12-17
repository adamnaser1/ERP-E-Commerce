"use client";
import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { createClient } from "@/lib/supabase/client";
import { extractDominantColor, type DetectedColor } from "@/lib/colorExtractor";

const TYPES: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/avif": "avif" };
const MAX_BYTES = 5 * 1024 * 1024;

export function ImageUploader({
  tenantId,
  images,
  onChange,
  onColorDetected,
}: {
  tenantId: string;
  images: string[];
  onChange: (next: string[]) => void;
  onColorDetected?: (color: DetectedColor, imageIndex: number) => void;
}) {
  const t = useTranslations("admin.form");
  const [supabase] = useState(() => createClient());
  const [error, setError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [detectedColors, setDetectedColors] = useState<Record<number, DetectedColor>>({});
  const input = useRef<HTMLInputElement>(null);

  // Automatically detect colors for images when loaded or changed
  useEffect(() => {
    let active = true;
    images.forEach(async (url, idx) => {
      if (detectedColors[idx]) return;
      const detected = await extractDominantColor(url);
      if (active && detected) {
        setDetectedColors((prev) => ({ ...prev, [idx]: detected }));
      }
    });
    return () => {
      active = false;
    };
  }, [images]);

  async function onFiles(files: FileList | null) {
    if (!files?.length) return;
    setError(null);
    setUploading(true);
    const added: string[] = [];
    for (const file of Array.from(files)) {
      const ext = TYPES[file.type];
      if (!ext || file.size > MAX_BYTES) { setError(t("errors.file_invalid")); continue; }
      // Folder = tenant id: storage policies only allow writing inside your own tenant's folder.
      const path = `${tenantId}/${crypto.randomUUID()}.${ext}`;
      const { error: upErr } = await supabase.storage.from("product-images")
        .upload(path, file, { contentType: file.type, cacheControl: "31536000", upsert: false });
      if (upErr) { setError(t("errors.upload_failed")); continue; }
      added.push(supabase.storage.from("product-images").getPublicUrl(path).data.publicUrl);
    }
    setUploading(false);
    if (input.current) input.current.value = "";
    onChange([...images, ...added].slice(0, 10));
  }

  function handleDragOver(e: React.DragEvent) {
    e.preventDefault();
    setIsDragging(true);
  }

  function handleDragLeave() {
    setIsDragging(false);
  }

  function handleDrop(e: React.DragEvent) {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files) {
      onFiles(e.dataTransfer.files);
    }
  }

  return (
    <div className="flex flex-col gap-3">
      {/* Visual Image Grid with Smart Color Detection */}
      {images.length > 0 && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 md:grid-cols-5">
          {images.map((url, i) => {
            const detected = detectedColors[i];
            return (
              <div
                key={url}
                className="group relative overflow-hidden rounded-xl border border-slate-200 bg-slate-50 shadow-xs transition hover:shadow-md"
              >
                <img src={url} alt="" className="aspect-square w-full object-cover" />

                {/* Dominant Color Badge */}
                {detected && (
                  <div className="absolute top-2 left-2 z-10 flex items-center gap-1.5 rounded-full bg-white/95 px-2 py-0.5 text-[11px] font-semibold text-slate-800 shadow-sm backdrop-blur-xs">
                    <span
                      className="inline-block h-3 w-3 rounded-full border border-black/20"
                      style={{ backgroundColor: detected.hex }}
                    />
                    <span>{detected.name}</span>
                  </div>
                )}

                {/* Quick Action: Apply Color to Variant */}
                {detected && onColorDetected && (
                  <button
                    type="button"
                    onClick={() => onColorDetected(detected, i)}
                    title="Créer une variante ou lier cette couleur"
                    className="absolute top-2 right-2 z-10 hidden rounded-full bg-primary/95 px-2 py-0.5 text-[10px] font-bold text-white shadow-sm group-hover:flex items-center gap-1 transition"
                  >
                    + Variante
                  </button>
                )}

                {/* Bottom Bar: Principal / Remove */}
                <div className="absolute inset-x-0 bottom-0 flex items-center justify-between gap-1 bg-gradient-to-t from-black/80 via-black/50 to-transparent p-2 text-[11px] text-white">
                  {i > 0 ? (
                    <button
                      type="button"
                      onClick={() => onChange([url, ...images.filter((u) => u !== url)])}
                      className="rounded px-1.5 py-0.5 font-medium hover:bg-white/20 transition"
                    >
                      ★ {t("makeMain")}
                    </button>
                  ) : (
                    <span className="font-semibold text-amber-300">★ Principale</span>
                  )}
                  <button
                    type="button"
                    onClick={() => onChange(images.filter((u) => u !== url))}
                    className="rounded px-1.5 py-0.5 text-red-300 hover:bg-red-500/20 hover:text-white transition"
                  >
                    {t("remove")}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Drag & Drop Area */}
      <div
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        onClick={() => input.current?.click()}
        className={`flex flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed p-6 text-center cursor-pointer transition ${
          isDragging
            ? "border-primary bg-primary/5 text-primary scale-[1.01]"
            : "border-slate-300 bg-slate-50/60 text-slate-600 hover:border-slate-400 hover:bg-slate-100/60"
        } ${uploading || images.length >= 10 ? "pointer-events-none opacity-60" : ""}`}
      >
        <input
          ref={input}
          type="file"
          accept={Object.keys(TYPES).join(",")}
          multiple
          hidden
          onChange={(e) => onFiles(e.target.files)}
        />
        <div className="flex h-12 w-12 items-center justify-center rounded-full bg-white shadow-xs text-xl">
          📸
        </div>
        <div className="text-sm">
          <span className="font-semibold text-primary">
            {uploading ? "Envoi des images en cours..." : "Cliquez ou glissez-déposez vos photos ici"}
          </span>
          <p className="mt-0.5 text-xs text-slate-500">
            JPG, PNG, WebP jusqu'à 5 Mo • <strong>Détection automatique des couleurs intégrée</strong> ✨
          </p>
        </div>
      </div>

      {error && <p role="alert" className="text-sm font-medium text-red-600">{error}</p>}
    </div>
  );
}
