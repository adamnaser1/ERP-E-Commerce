"use client";

import { useState, useTransition } from "react";
import { Link, useRouter } from "@/i18n/navigation";
import { createStocktakeSessionAction } from "../actions";

interface Props {
  sessions: {
    id: string;
    name: string;
    locationName: string;
    status: "open" | "closed";
    openedAt: string;
    closedAt: string | null;
  }[];
  locations: { id: string; name: string }[];
  locale: string;
}

export function StocktakeListClient({ sessions, locations, locale }: Props) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [showModal, setShowModal] = useState(false);
  const [name, setName] = useState("");
  const [locationId, setLocationId] = useState(locations[0]?.id ?? "");
  const [error, setError] = useState<string | null>(null);

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    startTransition(async () => {
      try {
        const fd = new FormData();
        fd.set("name", name);
        fd.set("locationId", locationId);
        const res = await createStocktakeSessionAction(fd);
        setShowModal(false);
        router.push(`/admin/inventory/stocktake/${res.session.id}`);
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : "Erreur de création.");
      }
    });
  };

  return (
    <div className="flex flex-col gap-6 animate-fade-in">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs text-slate-500 mb-1">
            <Link href="/admin/inventory" className="hover:text-primary transition">
              ← Retour à l&apos;inventaire
            </Link>
          </div>
          <h1 className="font-heading text-3xl font-bold tracking-tight text-slate-900">
            Inventaire Physique (الجرد)
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Comptage des stocks physiques avec scanner caméra et douchette code-barres.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowModal(true)}
          className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-bold text-white shadow-2xs hover:bg-slate-800 transition"
        >
          <span>+</span>
          <span>Démarrer un nouvel inventaire</span>
        </button>
      </div>

      {/* Session list */}
      <div className="overflow-x-auto rounded-2xl border border-slate-200/80 bg-white shadow-2xs">
        <table className="w-full text-left text-xs text-slate-600">
          <thead className="bg-slate-50/70 text-[11px] font-bold uppercase tracking-wider text-slate-400 border-b border-slate-200/80">
            <tr>
              <th className="px-4 py-3.5">Nom de la session</th>
              <th className="px-4 py-3.5">Emplacement</th>
              <th className="px-4 py-3.5">Statut</th>
              <th className="px-4 py-3.5">Ouverture</th>
              <th className="px-4 py-3.5">Clôture</th>
              <th className="px-4 py-3.5 text-center">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {sessions.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-12 text-center text-slate-400">
                  Aucune session d&apos;inventaire enregistrée. Démarrez-en une pour compter vos articles.
                </td>
              </tr>
            ) : (
              sessions.map((s) => {
                const isOpen = s.status === "open";
                return (
                  <tr key={s.id} className="hover:bg-slate-50/60 transition">
                    <td className="px-4 py-3 font-semibold text-slate-900">
                      {s.name}
                    </td>
                    <td className="px-4 py-3">{s.locationName}</td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold ${
                          isOpen
                            ? "bg-amber-100 text-amber-800 animate-pulse"
                            : "bg-slate-100 text-slate-600"
                        }`}
                      >
                        {isOpen ? "En cours (Ouvert)" : "Clôturé"}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-mono text-[11px] text-slate-500">
                      {new Date(s.openedAt).toLocaleString(locale, {
                        dateStyle: "short",
                        timeStyle: "short",
                      })}
                    </td>
                    <td className="px-4 py-3 font-mono text-[11px] text-slate-500">
                      {s.closedAt
                        ? new Date(s.closedAt).toLocaleString(locale, {
                            dateStyle: "short",
                            timeStyle: "short",
                          })
                        : "—"}
                    </td>
                    <td className="px-4 py-3 text-center">
                      <Link
                        href={`/admin/inventory/stocktake/${s.id}`}
                        className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-semibold transition ${
                          isOpen
                            ? "bg-slate-900 text-white hover:bg-slate-800"
                            : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                        }`}
                      >
                        <span>{isOpen ? "Continuer le comptage 📱" : "Voir le rapport 📄"}</span>
                      </Link>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Modal: New Stocktake */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl border border-slate-200 animate-in fade-in zoom-in-95">
            <h2 className="text-base font-bold text-slate-900">
              Démarrer une session d&apos;inventaire (الجرد)
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              Vous pourrez scanner vos articles un par un avec un smartphone ou une douchette USB.
            </p>

            {error && (
              <div className="mt-3 p-2 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs">
                {error}
              </div>
            )}

            <form onSubmit={handleCreate} className="mt-4 space-y-4 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Intitulé de la session
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Ex: Inventaire Annuel Novembre, Rayon Pantalons..."
                  className="w-full rounded-xl border border-slate-200 p-2 text-xs focus:ring-2 focus:ring-primary"
                  required
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Emplacement physique à inventorier
                </label>
                <select
                  value={locationId}
                  onChange={(e) => setLocationId(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 p-2 text-xs focus:ring-2 focus:ring-primary"
                  required
                >
                  {locations.map((loc) => (
                    <option key={loc.id} value={loc.id}>
                      {loc.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2 rounded-xl text-slate-600 hover:bg-slate-100 font-semibold transition"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={isPending}
                  className="px-4 py-2 rounded-xl bg-slate-900 text-white font-bold hover:bg-slate-800 transition disabled:opacity-50"
                >
                  {isPending ? "Démarrage..." : "Ouvrir la session"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

