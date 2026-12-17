"use client";

import React, { useState, useTransition } from "react";
import { formatMillimes, millimesToInput } from "@/lib/money";
import { GOVERNORATES } from "@/lib/shop/governorates";
import {
  saveShippingZoneAction,
  deleteShippingZoneAction,
  toggleShippingZoneAction,
  type ShippingZoneItem,
} from "./shippingActions";

interface Props {
  initialZones: ShippingZoneItem[];
}

const REGION_PRESETS: Array<{ name: string; nameAr: string; govs: string[] }> = [
  {
    name: "Grand Tunis",
    nameAr: "تونس الكبرى",
    govs: ["Tunis", "Ariana", "Ben Arous", "La Manouba"],
  },
  {
    name: "Sahel",
    nameAr: "الساحل",
    govs: ["Sousse", "Monastir", "Mahdia"],
  },
  {
    name: "Cap Bon & Nord",
    nameAr: "الوطن القبلي والشمال",
    govs: ["Nabeul", "Bizerte", "Zaghouan", "Béja", "Jendouba", "Le Kef", "Siliana"],
  },
  {
    name: "Sfax & Centre",
    nameAr: "صفاقس والوسط",
    govs: ["Sfax", "Kairouan", "Sidi Bouzid"],
  },
  {
    name: "Sud & Intérieur",
    nameAr: "الجنوب والداخل",
    govs: ["Gabès", "Médenine", "Tataouine", "Gafsa", "Tozeur", "Kébili", "Kasserine"],
  },
];

export function ShippingZonesManager({ initialZones }: Props) {
  const [zones, setZones] = useState<ShippingZoneItem[]>(initialZones);
  const [editingZone, setEditingZone] = useState<ShippingZoneItem | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  // Form State
  const [formName, setFormName] = useState("");
  const [formNameAr, setFormNameAr] = useState("");
  const [formFee, setFormFee] = useState("7.000");
  const [formFreeOver, setFormFreeOver] = useState("120.000");
  const [formDelivery, setFormDelivery] = useState("24h - 48h");
  const [formDeliveryAr, setFormDeliveryAr] = useState("24 - 48 ساعة");
  const [formGovs, setFormGovs] = useState<string[]>([]);
  const [formActive, setFormActive] = useState(true);

  function openCreate() {
    setEditingZone(null);
    setFormName("");
    setFormNameAr("");
    setFormFee("7.000");
    setFormFreeOver("120.000");
    setFormDelivery("24h - 48h");
    setFormDeliveryAr("24 - 48 ساعة");
    setFormGovs([]);
    setFormActive(true);
    setIsCreating(true);
    setError(null);
  }

  function openEdit(z: ShippingZoneItem) {
    setEditingZone(z);
    setFormName(z.name);
    setFormNameAr(z.nameAr || "");
    setFormFee(millimesToInput(z.feeMillimes));
    setFormFreeOver(z.freeShippingOverMillimes != null ? millimesToInput(z.freeShippingOverMillimes) : "");
    setFormDelivery(z.estimatedDelivery);
    setFormDeliveryAr(z.estimatedDeliveryAr);
    setFormGovs(z.governorates);
    setFormActive(z.isActive);
    setIsCreating(true);
    setError(null);
  }

  function toggleGov(gov: string) {
    setFormGovs((prev) => (prev.includes(gov) ? prev.filter((g) => g !== gov) : [...prev, gov]));
  }

  function applyPreset(preset: (typeof REGION_PRESETS)[0]) {
    setFormName(preset.name);
    setFormNameAr(preset.nameAr);
    setFormGovs(preset.govs);
  }

  function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    startTransition(async () => {
      const res = await saveShippingZoneAction({
        id: editingZone?.id,
        name: formName,
        nameAr: formNameAr || undefined,
        governorates: formGovs,
        feeTnd: formFee,
        freeOverTnd: formFreeOver,
        estimatedDelivery: formDelivery,
        estimatedDeliveryAr: formDeliveryAr,
        isActive: formActive,
      });

      if (!res.ok) {
        return setError(res.error || "Échec de l'enregistrement");
      }

      // Update local state
      if (editingZone) {
        setZones((prev) =>
          prev.map((z) =>
            z.id === editingZone.id
              ? {
                  ...z,
                  name: formName,
                  nameAr: formNameAr || null,
                  governorates: formGovs,
                  feeMillimes: Math.round(parseFloat(formFee) * 1000) || 7000,
                  freeShippingOverMillimes: formFreeOver ? Math.round(parseFloat(formFreeOver) * 1000) : null,
                  estimatedDelivery: formDelivery,
                  estimatedDeliveryAr: formDeliveryAr,
                  isActive: formActive,
                }
              : z
          )
        );
      } else {
        // Re-fetch or add optimistic
        window.location.reload();
      }

      setIsCreating(false);
      setEditingZone(null);
    });
  }

  function handleDelete(id: string) {
    if (!confirm("Êtes-vous sûr de vouloir supprimer cette zone de livraison ?")) return;
    startTransition(async () => {
      const res = await deleteShippingZoneAction(id);
      if (res.ok) {
        setZones((prev) => prev.filter((z) => z.id !== id));
      }
    });
  }

  function handleToggle(id: string, active: boolean) {
    startTransition(async () => {
      const res = await toggleShippingZoneAction(id, active);
      if (res.ok) {
        setZones((prev) => prev.map((z) => (z.id === id ? { ...z, isActive: active } : z)));
      }
    });
  }

  return (
    <div className="flex flex-col gap-6 rounded-3xl border border-slate-200/90 bg-white p-6 sm:p-8 shadow-xs">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-slate-100 pb-5">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-2xl">🚚</span>
            <h2 className="font-heading text-xl font-bold text-slate-900">
              Zones de livraison & Tarifs par gouvernorat (Tunisie)
            </h2>
          </div>
          <p className="mt-1 text-xs text-slate-500 max-w-2xl">
            Personnalisez les frais de port, les délais d'acheminement et les seuils de gratuité pour chaque région de Tunisie.
          </p>
        </div>

        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-primary/90 transition active:scale-98"
        >
          <span>+</span>
          <span>Ajouter une zone</span>
        </button>
      </div>

      {/* Inline Form / Modal Drawer */}
      {isCreating && (
        <form onSubmit={handleSave} className="rounded-2xl border-2 border-primary/25 bg-slate-50/80 p-5 space-y-5 animate-fade-in">
          <div className="flex items-center justify-between border-b border-slate-200/70 pb-3">
            <h3 className="font-heading text-sm font-bold text-slate-900">
              {editingZone ? `Modifier la zone : ${editingZone.name}` : "Nouvelle zone de livraison"}
            </h3>
            <button
              type="button"
              onClick={() => setIsCreating(false)}
              className="text-xs font-semibold text-slate-500 hover:text-slate-800"
            >
              ✕ Fermer
            </button>
          </div>

          {/* Quick Presets */}
          <div>
            <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1.5">
              Remplissage rapide par région tunisienne
            </label>
            <div className="flex flex-wrap gap-1.5">
              {REGION_PRESETS.map((p) => (
                <button
                  key={p.name}
                  type="button"
                  onClick={() => applyPreset(p)}
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:border-primary hover:text-primary transition shadow-2xs"
                >
                  📍 {p.name}
                </button>
              ))}
            </div>
          </div>

          {/* Zone Names & Tarifs */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Nom de la zone (FR) <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                required
                value={formName}
                onChange={(e) => setFormName(e.target.value)}
                placeholder="ex: Grand Tunis"
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-900"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Nom en arabe (AR)
              </label>
              <input
                type="text"
                dir="rtl"
                value={formNameAr}
                onChange={(e) => setFormNameAr(e.target.value)}
                placeholder="تونس الكبرى"
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-900"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Frais de livraison (TND) <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                required
                value={formFee}
                onChange={(e) => setFormFee(e.target.value)}
                placeholder="7.000"
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-900"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Livraison gratuite dès (TND)
              </label>
              <input
                type="text"
                value={formFreeOver}
                onChange={(e) => setFormFreeOver(e.target.value)}
                placeholder="120.000"
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-900"
              />
            </div>
          </div>

          {/* Delivery Delays */}
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Délai estimé (FR)
              </label>
              <input
                type="text"
                value={formDelivery}
                onChange={(e) => setFormDelivery(e.target.value)}
                placeholder="24h - 48h ou 2 à 3 jours"
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Délai estimé (AR)
              </label>
              <input
                type="text"
                dir="rtl"
                value={formDeliveryAr}
                onChange={(e) => setFormDeliveryAr(e.target.value)}
                placeholder="24 - 48 ساعة"
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900"
              />
            </div>
          </div>

          {/* Governorates Checkbox Grid */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="text-xs font-bold text-slate-700">
                Gouvernorats couverts ({formGovs.length}/24 sélectionnés) <span className="text-rose-500">*</span>
              </label>
              <div className="flex gap-2 text-[11px]">
                <button
                  type="button"
                  onClick={() => setFormGovs(GOVERNORATES.map((g) => g.fr))}
                  className="font-semibold text-primary hover:underline"
                >
                  Tout cocher
                </button>
                <span>•</span>
                <button
                  type="button"
                  onClick={() => setFormGovs([])}
                  className="font-semibold text-slate-500 hover:underline"
                >
                  Tout décocher
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 md:grid-cols-6 rounded-xl border border-slate-200 bg-white p-3 max-h-48 overflow-y-auto">
              {GOVERNORATES.map((g) => {
                const checked = formGovs.includes(g.fr);
                return (
                  <label
                    key={g.fr}
                    className={`flex items-center gap-2 rounded-lg p-1.5 text-xs font-medium cursor-pointer transition ${
                      checked ? "bg-primary/10 text-primary font-bold" : "hover:bg-slate-50 text-slate-700"
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleGov(g.fr)}
                      className="rounded border-slate-300 text-primary focus:ring-primary"
                    />
                    <span className="truncate">{g.fr}</span>
                  </label>
                );
              })}
            </div>
          </div>

          {error && <p className="text-xs font-bold text-rose-600">{error}</p>}

          <div className="flex items-center justify-between pt-2 border-t border-slate-200/80">
            <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={formActive}
                onChange={(e) => setFormActive(e.target.checked)}
                className="rounded border-slate-300 text-primary"
              />
              <span>Zone active et visible au checkout</span>
            </label>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setIsCreating(false)}
                className="rounded-xl px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-200 transition"
              >
                Annuler
              </button>
              <button
                type="submit"
                disabled={pending}
                className="rounded-xl bg-primary px-5 py-2 text-xs font-bold text-white shadow-sm hover:bg-primary/90 disabled:opacity-50 transition"
              >
                {pending ? "Enregistrement..." : "Enregistrer la zone"}
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Zones Table / Cards */}
      <div className="divide-y divide-slate-100">
        {zones.map((z) => (
          <div
            key={z.id}
            className={`flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 py-4 transition ${
              !z.isActive ? "opacity-60 bg-slate-50/50" : ""
            }`}
          >
            <div className="space-y-1.5 min-w-0">
              <div className="flex items-center gap-2.5">
                <span className="font-heading text-sm font-bold text-slate-900">{z.name}</span>
                {z.nameAr && <span className="text-xs text-slate-500 font-arabic font-medium">({z.nameAr})</span>}
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                    z.isActive ? "bg-emerald-100 text-emerald-800" : "bg-slate-200 text-slate-600"
                  }`}
                >
                  {z.isActive ? "Active" : "Désactivée"}
                </span>
                <span className="rounded-md bg-blue-50 px-2 py-0.5 text-[10px] font-semibold text-blue-700">
                  ⏱️ {z.estimatedDelivery}
                </span>
              </div>

              {/* Covered Governorates Chips */}
              <div className="flex flex-wrap items-center gap-1">
                {z.governorates.map((g) => (
                  <span
                    key={g}
                    className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-700"
                  >
                    {g}
                  </span>
                ))}
              </div>
            </div>

            {/* Pricing & Actions */}
            <div className="flex items-center gap-4 shrink-0 justify-between lg:justify-end">
              <div className="text-end">
                <p className="font-heading text-sm font-extrabold text-slate-900">
                  {formatMillimes(z.feeMillimes)}
                </p>
                <p className="text-[10px] text-slate-500">
                  {z.freeShippingOverMillimes
                    ? `Gratuit dès ${formatMillimes(z.freeShippingOverMillimes)}`
                    : "Pas de seuil gratuit"}
                </p>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleToggle(z.id, !z.isActive)}
                  className={`rounded-lg px-2.5 py-1 text-xs font-semibold border transition ${
                    z.isActive
                      ? "border-slate-200 text-slate-600 hover:bg-slate-100"
                      : "border-emerald-200 text-emerald-700 bg-emerald-50"
                  }`}
                >
                  {z.isActive ? "Désactiver" : "Activer"}
                </button>

                <button
                  type="button"
                  onClick={() => openEdit(z)}
                  className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100 transition"
                >
                  Modifier
                </button>

                <button
                  type="button"
                  onClick={() => handleDelete(z.id)}
                  className="rounded-lg border border-rose-200 px-2 py-1 text-xs font-semibold text-rose-600 hover:bg-rose-50 transition"
                  title="Supprimer"
                >
                  🗑️
                </button>
              </div>
            </div>
          </div>
        ))}

        {zones.length === 0 && (
          <div className="py-12 text-center text-xs text-slate-500">
            Aucune zone de livraison configurée. Le tarif par défaut de la boutique s'appliquera à toutes les commandes.
          </div>
        )}
      </div>
    </div>
  );
}

