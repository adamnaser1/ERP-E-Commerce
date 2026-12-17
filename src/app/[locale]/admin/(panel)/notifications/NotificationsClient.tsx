"use client";
import { useState, useTransition } from "react";
import { updateNotificationSettingsAction, retryNotificationAction } from "./actions";

interface NotificationRow {
  id: string;
  event: string;
  channel: string;
  recipient: string;
  status: string;
  attempts: number;
  max_attempts: number;
  error?: string | null;
  created_at: string;
  sent_at?: string | null;
}

interface Settings {
  notify_order_created: boolean;
  notify_order_confirmed: boolean;
  notify_order_shipped: boolean;
  notify_order_delivered: boolean;
  notify_order_cancelled: boolean;
  notify_owner_new_order: boolean;
  notify_owner_low_stock: boolean;
  notify_owner_payment_failed: boolean;
  owner_email: string;
  owner_phone: string;
  low_stock_threshold: number;
  whatsapp_enabled: boolean;
  email_enabled: boolean;
}

export function NotificationsClient({
  notifications: initialNotifications,
  settings: initialSettings,
}: {
  notifications: NotificationRow[];
  settings: Settings;
}) {
  const [filter, setFilter] = useState<string>("all");
  const [notifications, setNotifications] = useState(initialNotifications);
  const [settings, setSettings] = useState(initialSettings);
  const [tab, setTab] = useState<"history" | "settings">("history");
  const [msg, setMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [pending, start] = useTransition();

  function flash(type: "ok" | "err", text: string) {
    setMsg({ type, text });
    setTimeout(() => setMsg(null), 4000);
  }

  const filtered = notifications.filter((n) => {
    if (filter === "all") return true;
    return n.status === filter;
  });

  function handleRetry(id: string) {
    start(async () => {
      const res = await retryNotificationAction(id);
      if (res.ok) {
        setNotifications((prev) =>
          prev.map((n) => (n.id === id ? { ...n, status: "pending", attempts: 0, error: null } : n))
        );
        flash("ok", "Notification reprogrammée avec succès.");
      } else {
        flash("err", "Échec de la relance.");
      }
    });
  }

  function handleSaveSettings(e: React.FormEvent) {
    e.preventDefault();
    start(async () => {
      const res = await updateNotificationSettingsAction(settings);
      if (res.ok) {
        flash("ok", "Paramètres de notification enregistrés.");
      } else {
        flash("err", "Erreur lors de l'enregistrement.");
      }
    });
  }

  const statusBadgeClass: Record<string, string> = {
    sent: "bg-emerald-50 text-emerald-800 border-emerald-200",
    failed: "bg-rose-50 text-rose-800 border-rose-200",
    pending: "bg-amber-50 text-amber-800 border-amber-200",
    sending: "bg-blue-50 text-blue-800 border-blue-200",
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-heading text-2xl font-bold tracking-tight">Notifications & Alertes</h1>
          <p className="mt-1 text-sm text-neutral-500">
            Suivi des envois (e-mail & WhatsApp) et alertes automatiques d&apos;activité.
          </p>
        </div>

        {/* Tab switch */}
        <div className="inline-flex rounded-lg bg-neutral-100 p-1 text-xs font-semibold">
          <button
            type="button"
            onClick={() => setTab("history")}
            className={`rounded-md px-3.5 py-1.5 transition-colors ${
              tab === "history" ? "bg-white text-neutral-900 shadow-xs" : "text-neutral-500 hover:text-neutral-900"
            }`}
          >
            Historique ({notifications.length})
          </button>
          <button
            type="button"
            onClick={() => setTab("settings")}
            className={`rounded-md px-3.5 py-1.5 transition-colors ${
              tab === "settings" ? "bg-white text-neutral-900 shadow-xs" : "text-neutral-500 hover:text-neutral-900"
            }`}
          >
            Paramètres & Règles
          </button>
        </div>
      </div>

      {msg && (
        <div
          className={`rounded-lg px-4 py-3 text-xs font-medium border ${
            msg.type === "ok" ? "bg-emerald-50 text-emerald-800 border-emerald-200" : "bg-rose-50 text-rose-800 border-rose-200"
          }`}
        >
          {msg.text}
        </div>
      )}

      {/* TAB 1: HISTORY */}
      {tab === "history" && (
        <div className="space-y-4">
          {/* Filters */}
          <div className="flex items-center gap-2">
            {["all", "sent", "failed", "pending"].map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setFilter(f)}
                className={`rounded-full px-3 py-1 text-xs font-semibold capitalize transition-colors ${
                  filter === f
                    ? "bg-neutral-900 text-white"
                    : "bg-neutral-100 text-neutral-600 hover:bg-neutral-200"
                }`}
              >
                {f === "all" ? "Toutes" : f}
              </button>
            ))}
          </div>

          {/* Table */}
          {filtered.length === 0 ? (
            <div className="rounded-xl border border-neutral-200 bg-white p-12 text-center text-sm text-neutral-500">
              Aucune notification dans cette vue.
            </div>
          ) : (
            <div className="overflow-hidden rounded-xl border border-neutral-200 bg-white shadow-xs">
              <table className="w-full text-xs">
                <thead className="bg-neutral-50 border-b border-neutral-200">
                  <tr>
                    {["Événement", "Canal", "Destinataire", "Statut", "Tentatives", "Date", "Action"].map((h) => (
                      <th key={h} className="px-4 py-3 text-left font-semibold uppercase tracking-wider text-neutral-500">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-100">
                  {filtered.map((n) => (
                    <tr key={n.id} className="hover:bg-neutral-50/70 transition-colors">
                      <td className="px-4 py-3 font-semibold text-neutral-900">{n.event}</td>
                      <td className="px-4 py-3 uppercase font-mono text-[11px] text-neutral-600">{n.channel}</td>
                      <td className="px-4 py-3 font-mono text-neutral-700">{n.recipient}</td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-block rounded-full border px-2.5 py-0.5 text-[11px] font-semibold capitalize ${
                            statusBadgeClass[n.status] || "bg-neutral-100 text-neutral-800"
                          }`}
                        >
                          {n.status}
                        </span>
                        {n.error && (
                          <p className="mt-1 text-[10px] text-rose-600 max-w-xs truncate" title={n.error}>
                            {n.error}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3 text-neutral-600 font-mono">
                        {n.attempts}/{n.max_attempts}
                      </td>
                      <td className="px-4 py-3 text-neutral-500">
                        {new Date(n.created_at).toLocaleDateString("fr-TN", {
                          month: "short",
                          day: "numeric",
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </td>
                      <td className="px-4 py-3">
                        {n.status === "failed" && (
                          <button
                            type="button"
                            onClick={() => handleRetry(n.id)}
                            disabled={pending}
                            className="font-bold text-amber-700 hover:underline disabled:opacity-50"
                          >
                            Réessayer
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: SETTINGS */}
      {tab === "settings" && (
        <form onSubmit={handleSaveSettings} className="space-y-6 max-w-3xl">
          {/* Section A: Customer Alerts */}
          <div className="rounded-xl border border-neutral-200 bg-white p-6 space-y-4">
            <h3 className="text-xs font-bold uppercase tracking-wider text-neutral-700 border-b border-neutral-100 pb-2">
              Notifications Automatiques Client
            </h3>
            <div className="grid gap-3 sm:grid-cols-2">
              <Toggle
                label="Commande passée (Accusé de réception)"
                checked={settings.notify_order_created}
                onChange={(v) => setSettings({ ...settings, notify_order_created: v })}
              />
              <Toggle
                label="Commande confirmée"
                checked={settings.notify_order_confirmed}
                onChange={(v) => setSettings({ ...settings, notify_order_confirmed: v })}
              />
              <Toggle
                label="Commande expédiée (En livraison)"
                checked={settings.notify_order_shipped}
                onChange={(v) => setSettings({ ...settings, notify_order_shipped: v })}
              />
              <Toggle
                label="Commande livrée"
                checked={settings.notify_order_delivered}
                onChange={(v) => setSettings({ ...settings, notify_order_delivered: v })}
              />
              <Toggle
                label="Commande annulée"
                checked={settings.notify_order_cancelled}
                onChange={(v) => setSettings({ ...settings, notify_order_cancelled: v })}
              />
            </div>
          </div>

          {/* Section B: Owner Alerts */}
          <div className="rounded-xl border border-neutral-200 bg-white p-6 space-y-4">
            <h3 className="text-xs font-bold uppercase tracking-wider text-neutral-700 border-b border-neutral-100 pb-2">
              Alertes Commerçant (Boutique)
            </h3>
            <div className="grid gap-3 sm:grid-cols-2">
              <Toggle
                label="Nouvelle commande reçue"
                checked={settings.notify_owner_new_order}
                onChange={(v) => setSettings({ ...settings, notify_owner_new_order: v })}
              />
              <Toggle
                label="Alerte stock faible"
                checked={settings.notify_owner_low_stock}
                onChange={(v) => setSettings({ ...settings, notify_owner_low_stock: v })}
              />
              <Toggle
                label="Échec de paiement en ligne"
                checked={settings.notify_owner_payment_failed}
                onChange={(v) => setSettings({ ...settings, notify_owner_payment_failed: v })}
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-3 pt-3">
              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1">
                  E-mail de notification
                </label>
                <input
                  type="email"
                  value={settings.owner_email}
                  onChange={(e) => setSettings({ ...settings, owner_email: e.target.value })}
                  placeholder="contact@boutique.tn"
                  className="w-full rounded-lg border border-neutral-200 bg-neutral-50 px-3 py-2 text-xs text-neutral-900 focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1">
                  Téléphone WhatsApp
                </label>
                <input
                  type="tel"
                  value={settings.owner_phone}
                  onChange={(e) => setSettings({ ...settings, owner_phone: e.target.value })}
                  placeholder="25 452 145"
                  className="w-full rounded-lg border border-neutral-200 bg-neutral-50 px-3 py-2 text-xs text-neutral-900 focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1">
                  Seuil stock faible (unités)
                </label>
                <input
                  type="number"
                  min={1}
                  max={500}
                  value={settings.low_stock_threshold}
                  onChange={(e) => setSettings({ ...settings, low_stock_threshold: parseInt(e.target.value, 10) || 5 })}
                  className="w-full rounded-lg border border-neutral-200 bg-neutral-50 px-3 py-2 text-xs text-neutral-900 focus:bg-white focus:outline-none"
                />
              </div>
            </div>
          </div>

          {/* Section C: Channels */}
          <div className="rounded-xl border border-neutral-200 bg-white p-6 space-y-4">
            <h3 className="text-xs font-bold uppercase tracking-wider text-neutral-700 border-b border-neutral-100 pb-2">
              Canaux d&apos;envoi actifs
            </h3>
            <div className="grid gap-3 sm:grid-cols-2">
              <Toggle
                label="Canal E-mail (Resend / Brevo)"
                checked={settings.email_enabled}
                onChange={(v) => setSettings({ ...settings, email_enabled: v })}
              />
              <Toggle
                label="Canal WhatsApp (Direct / Webhook)"
                checked={settings.whatsapp_enabled}
                onChange={(v) => setSettings({ ...settings, whatsapp_enabled: v })}
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={pending}
            className="rounded-lg bg-black px-6 py-2.5 text-xs font-bold uppercase tracking-wider text-white hover:bg-neutral-800 transition disabled:opacity-50"
          >
            {pending ? "Enregistrement…" : "Enregistrer les règles"}
          </button>
        </form>
      )}
    </div>
  );
}

function Toggle({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label className="flex items-center justify-between gap-3 rounded-lg border border-neutral-100 bg-neutral-50/70 px-3.5 py-2.5 cursor-pointer hover:border-neutral-200 transition-colors">
      <span className="text-xs font-medium text-neutral-800">{label}</span>
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="size-4 rounded text-black focus:ring-black"
      />
    </label>
  );
}

