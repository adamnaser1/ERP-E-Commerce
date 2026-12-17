"use client";

import { useState, useTransition } from "react";
import { type Supplier } from "@/lib/erp/purchasing";
import { type Location } from "@/lib/erp/inventory";
import { createSupplierAction, updateSupplierAction, returnGoodsToSupplierAction } from "../actions";

interface Props {
  suppliers: Supplier[];
  locations: Location[];
}

export function SuppliersClient({ suppliers, locations }: Props) {
  const [search, setSearch] = useState("");
  const [isPending, startTransition] = useTransition();
  const [modalOpen, setModalOpen] = useState(false);
  const [editingSupplier, setEditingSupplier] = useState<Supplier | null>(null);
  const [returnModalSupplier, setReturnModalSupplier] = useState<Supplier | null>(null);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; message: string } | null>(null);

  // Return modal states
  const [returnLocationId, setReturnLocationId] = useState(locations[0]?.id || "");
  const [returnVariantId, setReturnVariantId] = useState("");
  const [returnQty, setReturnQty] = useState(1);
  const [returnCost, setReturnCost] = useState(0);
  const [returnReason, setReturnReason] = useState("");

  const formatTnd = (millimes: number) => (millimes / 1000).toFixed(3) + " TND";

  const filtered = suppliers.filter(
    (s) =>
      s.name.toLowerCase().includes(search.toLowerCase()) ||
      (s.contactName && s.contactName.toLowerCase().includes(search.toLowerCase())) ||
      (s.phone && s.phone.includes(search)) ||
      (s.taxId && s.taxId.includes(search))
  );

  const handleSaveSupplier = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    setFeedback(null);

    startTransition(async () => {
      try {
        if (editingSupplier) {
          formData.append("supplierId", editingSupplier.id);
          await updateSupplierAction(formData);
          setFeedback({ type: "success", message: "Fournisseur mis à jour avec succès." });
        } else {
          await createSupplierAction(formData);
          setFeedback({ type: "success", message: "Nouveau fournisseur créé avec succès." });
        }
        setModalOpen(false);
        setEditingSupplier(null);
      } catch (err: unknown) {
        setFeedback({
          type: "error",
          message: err instanceof Error ? err.message : "Erreur lors de l'enregistrement",
        });
      }
    });
  };

  const handleReturnGoods = (e: React.FormEvent) => {
    e.preventDefault();
    if (!returnModalSupplier) return;
    setFeedback(null);

    startTransition(async () => {
      try {
        await returnGoodsToSupplierAction({
          supplierId: returnModalSupplier.id,
          locationId: returnLocationId,
          reason: returnReason,
          lines: [
            {
              variantId: returnVariantId,
              qty: returnQty,
              unitCostHtMillimes: returnCost,
            },
          ],
        });
        setFeedback({
          type: "success",
          message: "Retour fournisseur enregistré et stock décrémenté avec succès.",
        });
        setReturnModalSupplier(null);
      } catch (err: unknown) {
        setFeedback({
          type: "error",
          message: err instanceof Error ? err.message : "Erreur lors du retour",
        });
      }
    });
  };

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-heading text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Répertoire des Fournisseurs
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Gérez vos fournisseurs, leurs coordonnées, matricules fiscaux et soldes comptables.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setEditingSupplier(null);
            setModalOpen(true);
          }}
          className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-primary/90 transition active:scale-98"
        >
          <span>+</span>
          <span>Nouveau Fournisseur</span>
        </button>
      </div>

      {feedback && (
        <div
          className={`rounded-xl p-4 text-sm font-medium ${
            feedback.type === "success"
              ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
              : "bg-rose-50 text-rose-800 border border-rose-200"
          }`}
        >
          {feedback.message}
        </div>
      )}

      {/* Search Input */}
      <div className="flex items-center gap-3">
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Rechercher par nom, contact, téléphone ou matricule fiscal..."
          className="w-full max-w-md rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary shadow-2xs"
        />
      </div>

      {/* Suppliers Table */}
      <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs">
        <table className="min-w-full divide-y divide-slate-100 text-left text-sm">
          <thead className="bg-slate-50/75 text-xs font-semibold uppercase tracking-wider text-slate-500">
            <tr>
              <th className="px-5 py-3.5">Fournisseur</th>
              <th className="px-5 py-3.5">Contact</th>
              <th className="px-5 py-3.5">Matricule Fiscal</th>
              <th className="px-5 py-3.5">Délai Paiement</th>
              <th className="px-5 py-3.5 text-right">Solde Dû</th>
              <th className="px-5 py-3.5 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-slate-700">
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={6} className="py-8 text-center text-sm text-slate-500">
                  Aucun fournisseur trouvé.
                </td>
              </tr>
            ) : (
              filtered.map((s) => (
                <tr key={s.id} className="hover:bg-slate-50/50 transition">
                  <td className="px-5 py-4 font-semibold text-slate-900">
                    <div>{s.name}</div>
                    {s.address && <div className="text-xs font-normal text-slate-500">{s.address}</div>}
                  </td>
                  <td className="px-5 py-4">
                    <div>{s.contactName || "—"}</div>
                    <div className="text-xs text-slate-500">
                      {s.phone} {s.email ? `· ${s.email}` : ""}
                    </div>
                  </td>
                  <td className="px-5 py-4 font-mono text-xs text-slate-600">{s.taxId || "—"}</td>
                  <td className="px-5 py-4">{s.paymentTermsDays} jours</td>
                  <td className="px-5 py-4 text-right">
                    <span
                      className={`font-bold ${
                        (s.balanceMillimes ?? 0) > 0 ? "text-amber-600" : "text-emerald-600"
                      }`}
                    >
                      {formatTnd(s.balanceMillimes ?? 0)}
                    </span>
                  </td>
                  <td className="px-5 py-4 text-right">
                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingSupplier(s);
                          setModalOpen(true);
                        }}
                        className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition"
                      >
                        Modifier
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Add / Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs animate-fade-in">
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
            <h2 className="font-heading text-lg font-bold text-slate-900">
              {editingSupplier ? "Modifier le fournisseur" : "Nouveau Fournisseur"}
            </h2>

            <form onSubmit={handleSaveSupplier} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
                  Raison Sociale / Nom *
                </label>
                <input
                  type="text"
                  name="name"
                  defaultValue={editingSupplier?.name || ""}
                  required
                  placeholder="ex: Société Textile Moderne"
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm focus:border-primary focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
                    Matricule Fiscal
                  </label>
                  <input
                    type="text"
                    name="taxId"
                    defaultValue={editingSupplier?.taxId || ""}
                    placeholder="1234567/A/M/000"
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm focus:border-primary focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
                    Délai de paiement (Jours)
                  </label>
                  <input
                    type="number"
                    name="paymentTermsDays"
                    defaultValue={editingSupplier?.paymentTermsDays ?? 30}
                    min={0}
                    max={365}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm focus:border-primary focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
                    Personne à contacter
                  </label>
                  <input
                    type="text"
                    name="contactName"
                    defaultValue={editingSupplier?.contactName || ""}
                    placeholder="ex: Mohamed Trabelsi"
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm focus:border-primary focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
                    Téléphone (WhatsApp)
                  </label>
                  <input
                    type="text"
                    name="phone"
                    defaultValue={editingSupplier?.phone || ""}
                    placeholder="+216 98 000 000"
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm focus:border-primary focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
                  Email
                </label>
                <input
                  type="email"
                  name="email"
                  defaultValue={editingSupplier?.email || ""}
                  placeholder="contact@fournisseur.tn"
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm focus:border-primary focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
                  Adresse physique
                </label>
                <input
                  type="text"
                  name="address"
                  defaultValue={editingSupplier?.address || ""}
                  placeholder="Zone Industrielle Charguia II, Tunis"
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm focus:border-primary focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
                  Remarques internes
                </label>
                <textarea
                  name="notes"
                  defaultValue={editingSupplier?.notes || ""}
                  rows={2}
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm focus:border-primary focus:outline-none"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => {
                    setModalOpen(false);
                    setEditingSupplier(null);
                  }}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={isPending}
                  className="rounded-xl bg-primary px-5 py-2 text-sm font-semibold text-white shadow-xs hover:bg-primary/90 disabled:opacity-50"
                >
                  {isPending ? "Enregistrement…" : "Enregistrer"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

