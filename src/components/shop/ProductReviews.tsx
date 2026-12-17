"use client";
import { useEffect, useState } from "react";
import { Link } from "@/i18n/navigation";

interface ReviewItem {
  id: string;
  author_name: string;
  rating: number;
  title: string | null;
  comment: string;
  images?: string[];
  is_verified_purchase: boolean;
  created_at: string;
}

interface ReviewSummary {
  avg: number;
  total: number;
  distribution: Record<number, number>;
}

export function ProductReviews({
  productId,
  locale,
}: {
  productId: string;
  locale: string;
}) {
  const [reviews, setReviews] = useState<ReviewItem[]>([]);
  const [summary, setSummary] = useState<ReviewSummary>({ avg: 0, total: 0, distribution: {} });
  const [canReview, setCanReview] = useState(false);
  const [hasPurchased, setHasPurchased] = useState(false);
  const [loading, setLoading] = useState(true);

  const [rating, setRating] = useState(5);
  const [title, setTitle] = useState("");
  const [comment, setComment] = useState("");
  const [images, setImages] = useState<string[]>([]);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const loadReviews = async () => {
    try {
      const res = await fetch(`/api/shop/reviews?productId=${encodeURIComponent(productId)}`);
      if (!res.ok) return;
      const data = await res.json();
      setReviews(data.reviews ?? []);
      setSummary(data.summary ?? { avg: 0, total: 0, distribution: {} });
      setCanReview(Boolean(data.viewer?.canReview));
      setHasPurchased(Boolean(data.viewer?.hasPurchased));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadReviews();
  }, [productId]);

  const handlePhotoSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []).slice(0, 3 - images.length);
    e.target.value = "";
    if (!files.length) return;
    setUploadingPhoto(true);
    setFeedback(null);
    try {
      for (const file of files) {
        const fd = new FormData();
        fd.append("file", file);
        const res = await fetch("/api/shop/reviews/upload", { method: "POST", body: fd });
        const data = await res.json();
        if (res.ok && data.ok && data.url) {
          setImages((prev) => [...prev, data.url].slice(0, 3));
        } else {
          setFeedback({
            type: "err",
            text: data.error === "file_too_large" ? "Image trop lourde (max 3 Mo)." : "Impossible d'envoyer la photo.",
          });
        }
      }
    } catch {
      setFeedback({ type: "err", text: "Erreur réseau lors de l'envoi de la photo." });
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!comment.trim() || submitting) return;
    setSubmitting(true);
    setFeedback(null);

    try {
      const res = await fetch("/api/shop/reviews", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ productId, rating, title, comment, images }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setFeedback({
          type: "err",
          text: data.details || "Impossible d'enregistrer votre avis.",
        });
      } else {
        setFeedback({
          type: "ok",
          text: data.isVerified
            ? "Merci ! Votre avis (Achat vérifié ✓) a été publié."
            : "Merci ! Votre avis a été publié.",
        });
        setTitle("");
        setComment("");
        setImages([]);
        await loadReviews();
      }
    } catch {
      setFeedback({ type: "err", text: "Erreur réseau. Réessayez." });
    } finally {
      setSubmitting(false);
    }
  };

  const dateFmt = new Intl.DateTimeFormat(locale, { dateStyle: "medium" });

  return (
    <section id="reviews" className="mt-12 border-t border-slate-200/80 pt-10 space-y-8">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <span className="text-[11px] font-bold uppercase tracking-widest text-slate-400">
            Avis Clients
          </span>
          <h2 className="font-heading text-2xl font-extrabold text-slate-950 mt-1">
            Évaluations & Avis Vérifiés
          </h2>
        </div>
        {summary.total > 0 && (
          <div className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-2.5 shadow-2xs">
            <span className="font-heading text-2xl font-extrabold text-slate-950">
              {summary.avg.toFixed(1)}
            </span>
            <div>
              <StarRow value={Math.round(summary.avg)} />
              <p className="text-[11px] text-slate-500 mt-0.5">
                Basé sur {summary.total} avis
              </p>
            </div>
          </div>
        )}
      </div>

      <div className="grid gap-8 lg:grid-cols-12">
        {/* Left: Rating Distribution + Review Form */}
        <div className="lg:col-span-5 space-y-6">
          {/* Distribution Bars */}
          <div className="rounded-2xl border border-slate-200/90 bg-white p-5 space-y-2.5 shadow-2xs">
            {[5, 4, 3, 2, 1].map((star) => {
              const count = summary.distribution[star] || 0;
              const pct = summary.total > 0 ? Math.round((count / summary.total) * 100) : 0;
              return (
                <div key={star} className="flex items-center gap-3 text-xs">
                  <span className="w-8 font-bold text-slate-700">{star} ★</span>
                  <div className="flex-1 h-2 rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-amber-400 transition-all duration-500"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <span className="w-10 text-end text-slate-500 font-medium">{pct}%</span>
                </div>
              );
            })}
          </div>

          {/* Write a Review Form */}
          <div className="rounded-2xl border border-slate-200/90 bg-slate-50/70 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-heading text-sm font-bold text-slate-900">
                Laisser un avis
              </h3>
              {canReview && hasPurchased && (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[10px] font-bold text-emerald-800">
                  ✓ Achat vérifié
                </span>
              )}
            </div>

            {!canReview ? (
              <div className="space-y-3 text-xs text-slate-600">
                <p>
                  Connectez-vous à votre compte client pour partager votre expérience sur cet article.
                </p>
                <Link
                  href="/login"
                  className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white hover:bg-black transition"
                >
                  Se connecter pour noter
                </Link>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-3">
                {/* Interactive Star Selector */}
                <div className="flex items-center gap-1.5">
                  {[1, 2, 3, 4, 5].map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setRating(s)}
                      className={`text-2xl transition-transform hover:scale-110 ${
                        s <= rating ? "text-amber-400" : "text-slate-300"
                      }`}
                      aria-label={`${s} étoiles`}
                    >
                      ★
                    </button>
                  ))}
                  <span className="ms-2 text-xs font-bold text-slate-700">{rating}/5</span>
                </div>

                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  maxLength={120}
                  placeholder="Titre de votre avis (optionnel)"
                  className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs focus:border-slate-900 focus:outline-none"
                />

                <textarea
                  rows={3}
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  required
                  minLength={5}
                  maxLength={1500}
                  placeholder="Partagez votre avis sur la qualité, l'utilisation, le rendu…"
                  className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs focus:border-slate-900 focus:outline-none"
                />

                {/* Photo upload */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 transition">
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <rect x="3" y="3" width="18" height="18" rx="2" />
                        <circle cx="8.5" cy="8.5" r="1.5" />
                        <polyline points="21 15 16 10 5 21" />
                      </svg>
                      <span>{uploadingPhoto ? "Envoi…" : `Ajouter des photos (${images.length}/3)`}</span>
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        multiple
                        disabled={uploadingPhoto || images.length >= 3}
                        onChange={handlePhotoSelect}
                        className="sr-only"
                      />
                    </label>
                    <span className="text-[10px] text-slate-400">JPG, PNG, WEBP · max 3 Mo</span>
                  </div>

                  {images.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {images.map((url, idx) => (
                        <div key={url} className="relative size-14 overflow-hidden rounded-lg border border-slate-200 bg-white">
                          <img src={url} alt="" className="size-full object-cover" />
                          <button
                            type="button"
                            onClick={() => setImages((prev) => prev.filter((_, i) => i !== idx))}
                            aria-label="Retirer la photo"
                            className="absolute top-0.5 end-0.5 flex size-4 items-center justify-center rounded-full bg-black/75 text-[10px] text-white"
                          >
                            ×
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {feedback && (
                  <p
                    className={`text-xs font-semibold ${
                      feedback.type === "ok" ? "text-emerald-700" : "text-rose-600"
                    }`}
                  >
                    {feedback.text}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={submitting || comment.trim().length < 5}
                  className="w-full rounded-xl bg-slate-900 py-2.5 text-xs font-bold text-white hover:bg-black disabled:opacity-50 transition"
                >
                  {submitting ? "Publication…" : "Publier mon avis"}
                </button>
              </form>
            )}
          </div>
        </div>

        {/* Right: Reviews List */}
        <div className="lg:col-span-7 space-y-4">
          {loading ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-6 text-xs text-slate-400">
              Chargement des avis…
            </div>
          ) : reviews.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center space-y-2">
              <p className="text-sm font-bold text-slate-700">Aucun avis pour le moment</p>
              <p className="text-xs text-slate-500">
                Soyez le premier à partager votre retour sur cet article !
              </p>
            </div>
          ) : (
            reviews.map((r) => (
              <article
                key={r.id}
                className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-2xs space-y-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <div className="flex size-8 items-center justify-center rounded-full bg-slate-900 text-xs font-bold text-white">
                      {r.author_name.slice(0, 1).toUpperCase()}
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-slate-900">{r.author_name}</span>
                        {r.is_verified_purchase && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                            ✓ Achat vérifié
                          </span>
                        )}
                      </div>
                      <StarRow value={r.rating} size="sm" />
                    </div>
                  </div>
                  <span className="text-[11px] text-slate-400">
                    {dateFmt.format(new Date(r.created_at))}
                  </span>
                </div>

                {r.title && <h4 className="text-xs font-bold text-slate-900 pt-1">{r.title}</h4>}
                <p className="text-xs leading-relaxed text-slate-600 whitespace-pre-line">
                  {r.comment}
                </p>
                {r.images && r.images.length > 0 && (
                  <div className="flex flex-wrap gap-2 pt-2">
                    {r.images.map((imgUrl) => (
                      <button
                        key={imgUrl}
                        type="button"
                        onClick={() => setLightboxUrl(imgUrl)}
                        className="size-16 overflow-hidden rounded-xl border border-slate-200 bg-slate-50 hover:opacity-90 transition"
                      >
                        <img src={imgUrl} alt="Photo client" className="size-full object-cover" />
                      </button>
                    ))}
                  </div>
                )}
              </article>
            ))
          )}
        </div>
      </div>

      {/* Photo Lightbox */}
      {lightboxUrl && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-xs"
          onClick={() => setLightboxUrl(null)}
        >
          <div className="relative max-h-[90dvh] max-w-3xl" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              onClick={() => setLightboxUrl(null)}
              className="absolute -top-3 -end-3 flex size-8 items-center justify-center rounded-full bg-white text-black shadow-lg font-bold"
              aria-label="Fermer"
            >
              ×
            </button>
            <img src={lightboxUrl} alt="Photo client" className="max-h-[85dvh] w-auto rounded-2xl object-contain shadow-2xl" />
          </div>
        </div>
      )}
    </section>
  );
}

function StarRow({ value, size = "md" }: { value: number; size?: "sm" | "md" }) {
  return (
    <div className={`flex items-center gap-0.5 ${size === "sm" ? "text-xs" : "text-sm"}`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <span key={i} className={i <= value ? "text-amber-400" : "text-slate-200"}>
          ★
        </span>
      ))}
    </div>
  );
}

