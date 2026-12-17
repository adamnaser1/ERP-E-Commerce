"use client";
import { useState, useTransition } from "react";
import { TurnstileWidget } from "@/components/TurnstileWidget";
import { lookupOrderTrackingAction, type OrderTrackingResult } from "./actions";

function projectTunisia(lat: number, lng: number): { x: number; y: number } {
  // Bounding box for Tunisia: lat 30.2..37.6, lng 7.5..11.6
  const x = ((lng - 7.5) / (11.6 - 7.5)) * 220 + 40;
  const y = ((37.6 - lat) / (37.6 - 30.2)) * 220 + 20;
  return {
    x: Math.max(24, Math.min(276, x)),
    y: Math.max(16, Math.min(244, y)),
  };
}

function LiveRouteMap({
  shopName,
  currentLat,
  currentLng,
  currentLabel,
  destLat,
  destLng,
  destLabel,
}: {
  shopName: string;
  currentLat: number | null;
  currentLng: number | null;
  currentLabel: string;
  destLat: number | null;
  destLng: number | null;
  destLabel: string;
}) {
  // Default origin: Tunis (36.8065, 10.1815)
  const origin = projectTunisia(36.8065, 10.1815);
  const dest = destLat && destLng ? projectTunisia(destLat, destLng) : projectTunisia(34.7406, 10.7603);
  const live =
    currentLat && currentLng
      ? projectTunisia(currentLat, currentLng)
      : { x: (origin.x + dest.x) / 2, y: (origin.y + dest.y) / 2 };

  const googleMapsUrl =
    currentLat && currentLng
      ? `https://www.google.com/maps/search/?api=1&query=${currentLat},${currentLng}`
      : destLat && destLng
      ? `https://www.google.com/maps/search/?api=1&query=${destLat},${destLng}`
      : null;

  return (
    <div className="rounded-2xl border border-neutral-200 dark:border-white/15 bg-slate-50/70 dark:bg-zinc-950 p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="relative flex size-2.5">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
            <span className="relative inline-flex rounded-full size-2.5 bg-emerald-500" />
          </span>
          <span className="text-xs font-bold uppercase tracking-wider text-neutral-800 dark:text-zinc-200">
            Carte d&apos;acheminement
          </span>
        </div>
        {googleMapsUrl && (
          <a
            href={googleMapsUrl}
            target="_blank"
            rel="noreferrer"
            className="text-[11px] font-bold text-[#0F7C7C] hover:underline"
          >
            Ouvrir dans Google Maps ↗
          </a>
        )}
      </div>

      <div className="relative overflow-hidden rounded-xl border border-neutral-200/80 dark:border-white/10 bg-white dark:bg-black">
        <svg viewBox="0 0 300 260" className="w-full h-56">
          <defs>
            <pattern id="mapGrid" width="20" height="20" patternUnits="userSpaceOnUse">
              <path d="M 20 0 L 0 0 0 20" fill="none" stroke="currentColor" className="text-slate-100 dark:text-zinc-900" strokeWidth="1" />
            </pattern>
          </defs>
          <rect width="300" height="260" fill="url(#mapGrid)" />

          {/* Route dashed line: Origin -> Live -> Destination */}
          <path
            d={`M ${origin.x} ${origin.y} Q ${(origin.x + live.x) / 2 + 18} ${(origin.y + live.y) / 2} ${live.x} ${live.y} T ${dest.x} ${dest.y}`}
            fill="none"
            stroke="#0F7C7C"
            strokeWidth="2.5"
            strokeDasharray="5 5"
          />

          {/* Origin Pin */}
          <g transform={`translate(${origin.x}, ${origin.y})`}>
            <circle r="5" fill="#0f172a" stroke="#fff" strokeWidth="2" />
            <text x="9" y="4" fontSize="9" fontWeight="700" fill="currentColor" className="text-slate-600 dark:text-zinc-400">
              {shopName}
            </text>
          </g>

          {/* Destination Pin */}
          <g transform={`translate(${dest.x}, ${dest.y})`}>
            <circle r="5.5" fill="#f59e0b" stroke="#fff" strokeWidth="2" />
            <text x="9" y="4" fontSize="9" fontWeight="700" fill="currentColor" className="text-slate-700 dark:text-zinc-300">
              {destLabel}
            </text>
          </g>

          {/* Live Package Pin */}
          <g transform={`translate(${live.x}, ${live.y})`}>
            <circle r="14" fill="#10b981" fillOpacity="0.2" />
            <circle r="7" fill="#10b981" stroke="#fff" strokeWidth="2.5" />
            <rect x="10" y="-11" width={Math.min(Math.max(currentLabel.length * 5.8 + 14, 70), 150)} height="20" rx="6" fill="#0f172a" />
            <text x="17" y="2" fontSize="9" fontWeight="700" fill="#fff">
              {currentLabel.slice(0, 24)}
            </text>
          </g>
        </svg>
      </div>
    </div>
  );
}

export function OrderTrackingClient({
  shopName,
  currency,
  initialOrder,
  initialPhone,
}: {
  shopName: string;
  currency: string;
  initialOrder?: string;
  initialPhone?: string;
}) {
  const [orderNumber, setOrderNumber] = useState(initialOrder || "");
  const [phone, setPhone] = useState(initialPhone || "");
  const [turnstileToken, setTurnstileToken] = useState("");
  const [pending, start] = useTransition();
  const [result, setResult] = useState<OrderTrackingResult["data"] | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setResult(null);

    const num = parseInt(orderNumber.replace(/[^0-9]/g, ""), 10);
    if (isNaN(num)) {
      setErrorMsg("Veuillez saisir un numéro de commande valide.");
      return;
    }

    start(async () => {
      const res = await lookupOrderTrackingAction({
        orderNumber: num,
        phone,
        turnstileToken,
      });

      if (res.ok && res.data) {
        setResult(res.data);
      } else {
        const errorMap: Record<string, string> = {
          not_found: "Aucune commande trouvée avec ce numéro et ce téléphone.",
          rate_limited: "Trop de tentatives. Veuillez patienter une minute avant de réessayer.",
          captcha_failed: "Vérification de sécurité échouée. Veuillez recharger la page.",
          validation: "Veuillez vérifier les informations saisies.",
          failed: "Erreur lors de la recherche. Réessayez dans quelques instants.",
        };
        setErrorMsg(errorMap[res.error || "failed"] || "Erreur de recherche.");
      }
    });
  }

  const statusBadges: Record<string, { label: string; color: string }> = {
    pending: { label: "En attente de confirmation", color: "bg-neutral-100 text-neutral-800 border-neutral-300" },
    confirmed: { label: "Confirmée — En préparation", color: "bg-blue-50 text-blue-800 border-blue-200" },
    shipped: { label: "En cours de livraison", color: "bg-amber-50 text-amber-800 border-amber-200" },
    delivered: { label: "Livrée", color: "bg-emerald-50 text-emerald-800 border-emerald-200" },
    cancelled: { label: "Annulée", color: "bg-red-50 text-red-800 border-red-200" },
    returned: { label: "Retournée", color: "bg-neutral-200 text-neutral-700 border-neutral-300" },
  };

  return (
    <div className="mx-auto max-w-2xl px-4 py-12 sm:py-16">
      {/* Title */}
      <div className="text-center mb-10">
        <span className="font-heading text-xs font-black tracking-[0.24em] uppercase text-neutral-400">
          Suivi de Colis & Localisation
        </span>
        <h1 className="mt-2 font-heading text-2xl sm:text-3xl font-extrabold uppercase tracking-widest text-neutral-900 dark:text-white">
          Suivre Ma Commande
        </h1>
        <p className="mt-2 text-xs sm:text-sm text-neutral-500 max-w-md mx-auto">
          Renseignez votre numéro de commande et votre téléphone pour consulter son statut et sa localisation en temps réel.
        </p>
      </div>

      {/* Search Card */}
      <div className="rounded-2xl border border-neutral-200/90 dark:border-white/15 bg-white dark:bg-zinc-950 p-6 sm:p-8 shadow-sm">
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-neutral-700 dark:text-zinc-300 mb-1.5">
              Numéro de commande
            </label>
            <input
              type="text"
              required
              value={orderNumber}
              onChange={(e) => setOrderNumber(e.target.value)}
              placeholder="Ex : 70"
              className="w-full rounded-xl border border-neutral-200 dark:border-white/15 bg-neutral-50/60 dark:bg-zinc-900 px-4 py-3 text-sm text-neutral-900 dark:text-white placeholder:text-neutral-400 focus:border-black focus:bg-white focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-neutral-700 dark:text-zinc-300 mb-1.5">
              Numéro de téléphone
            </label>
            <input
              type="tel"
              required
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="Ex : 25 658 752"
              className="w-full rounded-xl border border-neutral-200 dark:border-white/15 bg-neutral-50/60 dark:bg-zinc-900 px-4 py-3 text-sm text-neutral-900 dark:text-white placeholder:text-neutral-400 focus:border-black focus:bg-white focus:outline-none"
            />
          </div>

          <div className="pt-1">
            <TurnstileWidget onToken={(token) => setTurnstileToken(token || "")} />
          </div>

          {errorMsg && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-xs font-medium text-rose-800">
              {errorMsg}
            </div>
          )}

          <button
            type="submit"
            disabled={pending}
            className="w-full rounded-xl bg-black dark:bg-white py-3.5 text-xs font-bold uppercase tracking-[0.2em] text-white dark:text-black hover:bg-neutral-800 transition-colors disabled:opacity-50"
          >
            {pending ? "Recherche en cours…" : "Vérifier le statut →"}
          </button>
        </form>
      </div>

      {/* Result Display */}
      {result && (
        <div className="mt-8 rounded-2xl border border-neutral-200/90 dark:border-white/15 bg-white dark:bg-zinc-950 p-6 sm:p-8 shadow-sm animate-fade-in space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-neutral-100 dark:border-white/10 pb-5">
            <div>
              <span className="text-[11px] font-mono uppercase tracking-widest text-neutral-400">
                Commande #{result.orderNumber}
              </span>
              <p className="mt-0.5 text-xs text-neutral-500">
                Passée le {new Date(result.createdAt).toLocaleDateString("fr-TN", {
                  year: "numeric",
                  month: "long",
                  day: "numeric",
                  hour: "2-digit",
                  minute: "2-digit",
                })}
              </p>
            </div>
            <div>
              <span
                className={`inline-block rounded-full border px-3 py-1 text-xs font-semibold ${
                  statusBadges[result.status]?.color || "bg-neutral-100 text-neutral-800"
                }`}
              >
                {statusBadges[result.status]?.label || result.status}
              </span>
            </div>
          </div>

          {/* Live Location Banner + Courier + Tracking Code */}
          {(result.currentLocation || result.destination.city || result.trackingCode) && (
            <div className="rounded-2xl border border-emerald-200/80 dark:border-emerald-900/40 bg-emerald-50/50 dark:bg-emerald-950/20 p-4 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-base">📍</span>
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                      Position actuelle du colis
                    </p>
                    <p className="text-sm font-extrabold text-slate-900 dark:text-white">
                      {result.currentLocation ||
                        (result.status === "delivered"
                          ? `Livré à ${[result.destination.city, result.destination.governorate].filter(Boolean).join(", ")}`
                          : result.status === "shipped"
                          ? `En transit vers ${[result.destination.city, result.destination.governorate].filter(Boolean).join(", ")}`
                          : `En préparation (${shopName})`)}
                    </p>
                  </div>
                </div>

                {result.trackingCode && (
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(result.trackingCode!);
                      setCopiedCode(true);
                      setTimeout(() => setCopiedCode(false), 1800);
                    }}
                    className="rounded-xl border border-emerald-300/70 bg-white dark:bg-zinc-900 px-3 py-1.5 font-mono text-[11px] font-bold text-slate-800 dark:text-white hover:bg-emerald-50 transition"
                    title="Copier le code de suivi"
                  >
                    {result.courierName ? `${result.courierName} · ` : ""}
                    {result.trackingCode} {copiedCode ? "✓" : "📋"}
                  </button>
                )}
              </div>

              {result.locationUpdatedAt && (
                <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                  Dernière mise à jour :{" "}
                  {new Date(result.locationUpdatedAt).toLocaleDateString("fr-TN", {
                    day: "numeric",
                    month: "short",
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </p>
              )}
            </div>
          )}

          {/* Visual Route Map */}
          {result.status !== "cancelled" && (
            <LiveRouteMap
              shopName={shopName}
              currentLat={result.currentLat}
              currentLng={result.currentLng}
              currentLabel={
                result.currentLocation ||
                (result.status === "delivered"
                  ? "Livré ✓"
                  : result.status === "shipped"
                  ? "En transit"
                  : "Boutique")
              }
              destLat={result.destination.lat}
              destLng={result.destination.lng}
              destLabel={[result.destination.city, result.destination.governorate].filter(Boolean).join(", ") || "Destination"}
            />
          )}

          {/* Location Checkpoints History */}
          {result.locationHistory.length > 0 && (
            <div className="space-y-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-neutral-500">
                Historique des localisations
              </h3>
              <ul className="space-y-2">
                {result.locationHistory.map((ev, idx) => (
                  <li
                    key={ev.id}
                    className={`flex items-start justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-xs ${
                      idx === 0
                        ? "border-emerald-200 bg-emerald-50/40 dark:border-emerald-900/40 dark:bg-emerald-950/20"
                        : "border-neutral-100 bg-neutral-50/60 dark:border-white/10 dark:bg-zinc-900/50"
                    }`}
                  >
                    <div>
                      <p className="font-bold text-neutral-900 dark:text-white">
                        {idx === 0 ? "📍 " : "• "}
                        {ev.locationName}
                        {(ev.city || ev.governorate) && (
                          <span className="font-normal text-neutral-500 ms-1">
                            — {[ev.city, ev.governorate].filter(Boolean).join(", ")}
                          </span>
                        )}
                      </p>
                      {ev.statusNote && <p className="mt-0.5 text-[11px] text-neutral-500">{ev.statusNote}</p>}
                    </div>
                    <span className="text-[11px] text-neutral-400 shrink-0">
                      {new Date(ev.createdAt).toLocaleDateString("fr-TN", {
                        day: "numeric",
                        month: "short",
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Timeline */}
          {result.status !== "cancelled" && (
            <div className="py-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-neutral-500 mb-6">
                Progression de l&apos;acheminement
              </h3>
              <div className="relative pl-6 space-y-6 before:absolute before:left-2 before:top-2 before:bottom-2 before:w-0.5 before:bg-neutral-200">
                {result.timeline.map((step) => (
                  <div key={step.key} className="relative flex items-start gap-4">
                    <span
                      className={`absolute -left-6 mt-1 flex size-4 items-center justify-center rounded-full ring-4 ring-white dark:ring-zinc-950 ${
                        step.completed
                          ? "bg-black dark:bg-white text-white dark:text-black"
                          : "bg-neutral-200 dark:bg-zinc-800 text-transparent"
                      }`}
                    >
                      {step.completed && (
                        <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3">
                          <polyline points="20 6 9 17 4 12" />
                        </svg>
                      )}
                    </span>
                    <div>
                      <p className={`text-xs font-bold uppercase tracking-wider ${step.completed ? "text-neutral-900 dark:text-white" : "text-neutral-400"}`}>
                        {step.label}
                      </p>
                      {step.date && (
                        <p className="text-[11px] text-neutral-400 mt-0.5">
                          {new Date(step.date).toLocaleDateString("fr-TN", {
                            day: "numeric",
                            month: "short",
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </p>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Cancelled Alert */}
          {result.status === "cancelled" && (
            <div className="rounded-xl border border-rose-200 bg-rose-50/60 p-4 text-xs text-rose-800">
              <p className="font-bold uppercase tracking-wider">Cette commande a été annulée.</p>
              {result.cancelReason && <p className="mt-1">Motif : {result.cancelReason}</p>}
            </div>
          )}

          {/* Quick Summary */}
          <div className="rounded-xl bg-neutral-50 dark:bg-zinc-900 border border-neutral-100 dark:border-white/10 p-4 text-xs space-y-2">
            {(result.destination.city || result.destination.governorate) && (
              <div className="flex justify-between text-neutral-600 dark:text-zinc-400">
                <span>Destination :</span>
                <span className="font-semibold text-neutral-900 dark:text-white">
                  {[result.destination.city, result.destination.governorate].filter(Boolean).join(", ")}
                </span>
              </div>
            )}
            <div className="flex justify-between text-neutral-600 dark:text-zinc-400">
              <span>Articles :</span>
              <span className="font-semibold text-neutral-900 dark:text-white">{result.itemsCount} article{result.itemsCount > 1 ? "s" : ""}</span>
            </div>
            <div className="flex justify-between text-neutral-600 dark:text-zinc-400">
              <span>Mode de règlement :</span>
              <span className="font-semibold text-neutral-900 dark:text-white uppercase">{result.paymentMethod}</span>
            </div>
            <div className="flex justify-between border-t border-neutral-200 dark:border-white/10 pt-2 text-sm font-bold text-neutral-900 dark:text-white">
              <span>Total TTC :</span>
              <span>{(result.totalMillimes / 1000).toFixed(3)} {currency}</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
