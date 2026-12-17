"use client";
import { useState, useTransition } from "react";
import { useRouter } from "@/i18n/navigation";
import { useAdminFeedback } from "@/components/admin/AdminFeedbackProvider";
import {
  toggleAutomationRuleAction,
  updateAutomationConfigAction,
  runAutomationNowAction,
} from "./actions";

interface AutomationRule {
  id: string;
  rule_key: string;
  name: string;
  description: string;
  is_enabled: boolean;
  config: Record<string, number>;
  last_run_at: string | null;
  last_status: string | null;
  runs_count: number;
}

interface AutomationRun {
  id: string;
  rule_key: string;
  trigger_source: string;
  items_matched: number;
  actions_enqueued: number;
  summary: string;
  status: string;
  created_at: string;
}

const RULE_ICONS: Record<string, string> = {
  low_stock_alert: "⚠️",
  post_delivery_review: "⭐",
  stale_pending_order_alert: "⏳",
  daily_owner_digest: "📊",
};

const CONFIG_LABELS: Record<string, { label: string; unit: string }> = {
  threshold: { label: "Seuil stock critique", unit: "unités" },
  delay_days: { label: "Délai après livraison", unit: "jours" },
  stale_hours: { label: "Délai d'alerte pending", unit: "heures" },
  hour: { label: "Heure d'envoi", unit: "h (Tunisie)" },
};

export function AutomationsClient({
  initialRules,
  initialRuns,
}: {
  initialRules: AutomationRule[];
  initialRuns: AutomationRun[];
}) {
  const router = useRouter();
  const { confirm, showLoading, showSuccess } = useAdminFeedback();
  const [rules, setRules] = useState<AutomationRule[]>(initialRules);
  const [runs] = useState<AutomationRun[]>(initialRuns);
  const [isPending, startTransition] = useTransition();
  const [feedback, setFeedback] = useState<string | null>(null);

  const handleToggle = (rule: AutomationRule) => {
    const next = !rule.is_enabled;
    setRules((prev) =>
      prev.map((r) => (r.id === rule.id ? { ...r, is_enabled: next } : r))
    );
    showLoading("Mise à jour du workflow…");
    startTransition(async () => {
      await toggleAutomationRuleAction(rule.id, next);
      showSuccess(`Workflow "${rule.name}" ${next ? "activé" : "désactivé"}.`);
      router.refresh();
    });
  };

  const handleConfigChange = (ruleId: string, key: string, val: number) => {
    setRules((prev) =>
      prev.map((r) =>
        r.id === ruleId ? { ...r, config: { ...r.config, [key]: val } } : r
      )
    );
  };

  const handleSaveConfig = (rule: AutomationRule) => {
    setFeedback(null);
    showLoading("Enregistrement des paramètres…");
    startTransition(async () => {
      const res = await updateAutomationConfigAction(rule.id, rule.config);
      if (res.ok) {
        const msg = `Paramètres enregistrés pour "${rule.name}".`;
        setFeedback(msg);
        showSuccess(msg);
        router.refresh();
      }
    });
  };

  const handleRunNow = async (ruleKey?: string) => {
    const ok = await confirm({
      title: ruleKey ? "Tester ce workflow ?" : "Exécuter tous les workflows actifs ?",
      message: "Cela va analyser les règles et mettre en file les notifications correspondantes.",
      confirmLabel: "▶ Exécuter",
    });
    if (!ok) return;

    setFeedback(null);
    showLoading("Exécution des workflows en cours…");
    startTransition(async () => {
      const res = await runAutomationNowAction(ruleKey);
      if (res.ok) {
        const totalEnq = res.results.reduce((s, r) => s + r.actionsEnqueued, 0);
        const msg = `Workflow(s) exécuté(s) : ${res.results.length} règle(s) évaluée(s), ${totalEnq} notification(s) mise(s) en file.`;
        setFeedback(msg);
        showSuccess(msg);
        router.refresh();
      }
    });
  };

  return (
    <div className="space-y-8 pb-12 animate-fade-in">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <h1 className="font-heading text-2xl sm:text-3xl font-extrabold text-slate-950 flex items-center gap-2.5">
            <span>⚡</span>
            <span>Automatisations & Workflows</span>
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-1">
            Règles automatiques en arrière-plan (alertes stock critique, relances avis clients, commandes oubliées, bilan quotidien).
          </p>
        </div>

        <button
          type="button"
          disabled={isPending}
          onClick={() => handleRunNow()}
          className="inline-flex items-center gap-2 rounded-xl bg-slate-950 px-4 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-black disabled:opacity-50 transition"
        >
          <span>▶</span>
          <span>{isPending ? "Exécution…" : "Tout exécuter maintenant"}</span>
        </button>
      </div>

      {feedback && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-800">
          ✅ {feedback}
        </div>
      )}

      {/* Rules Grid */}
      <div className="grid gap-5 md:grid-cols-2">
        {rules.map((rule) => {
          const configEntries = Object.entries(rule.config || {});
          return (
            <div
              key={rule.id}
              className={`rounded-2xl border p-5 shadow-2xs transition space-y-4 ${
                rule.is_enabled
                  ? "border-slate-200 bg-white"
                  : "border-slate-200/70 bg-slate-50/80 opacity-80"
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-lg">
                    {RULE_ICONS[rule.rule_key] || "⚡"}
                  </div>
                  <div>
                    <h2 className="font-heading text-sm font-bold text-slate-950">
                      {rule.name}
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">{rule.description}</p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => handleToggle(rule)}
                  disabled={isPending}
                  className={`shrink-0 rounded-full px-3 py-1 text-[11px] font-bold transition ${
                    rule.is_enabled
                      ? "bg-emerald-100 text-emerald-800 hover:bg-emerald-200"
                      : "bg-slate-200 text-slate-600 hover:bg-slate-300"
                  }`}
                >
                  {rule.is_enabled ? "🟢 Actif" : "⚪ Inactif"}
                </button>
              </div>

              {/* Config Controls */}
              {configEntries.length > 0 && (
                <div className="flex flex-wrap items-end gap-3 rounded-xl bg-slate-50 p-3 border border-slate-100">
                  {configEntries.map(([k, v]) => {
                    const meta = CONFIG_LABELS[k] || { label: k, unit: "" };
                    return (
                      <label key={k} className="flex flex-col gap-1 text-[11px] font-semibold text-slate-700">
                        <span>{meta.label}</span>
                        <div className="flex items-center gap-1.5">
                          <input
                            type="number"
                            min={0}
                            max={1000}
                            value={v}
                            onChange={(e) =>
                              handleConfigChange(rule.id, k, parseInt(e.target.value, 10) || 0)
                            }
                            className="w-20 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-bold text-slate-900"
                          />
                          <span className="text-slate-500 font-normal">{meta.unit}</span>
                        </div>
                      </label>
                    );
                  })}
                  <button
                    type="button"
                    disabled={isPending}
                    onClick={() => handleSaveConfig(rule)}
                    className="ms-auto rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-[11px] font-bold text-slate-800 hover:bg-slate-100 transition"
                  >
                    Enregistrer
                  </button>
                </div>
              )}

              {/* Footer stats + Manual Trigger */}
              <div className="flex items-center justify-between pt-1 text-[11px] text-slate-500 border-t border-slate-100">
                <div>
                  <span>Exécutions : <strong>{rule.runs_count}</strong></span>
                  {rule.last_run_at && (
                    <span className="ms-3">
                      Dernière : {new Date(rule.last_run_at).toLocaleString("fr-FR")}
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  disabled={isPending}
                  onClick={() => handleRunNow(rule.rule_key)}
                  className="font-bold text-slate-900 hover:underline"
                >
                  ▶ Tester
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Execution History Log */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-bold text-sm text-slate-900 uppercase tracking-wider">
            📋 Historique des Exécutions Récentes
          </h2>
          <span className="text-[11px] text-slate-400">30 dernières exécutions</span>
        </div>

        {runs.length === 0 ? (
          <p className="text-xs text-slate-400 py-6 text-center">
            Aucune exécution enregistrée pour le moment. Cliquez sur « Tout exécuter maintenant » pour lancer un cycle.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-start text-slate-500">
                  <th className="py-2 text-start">Workflow</th>
                  <th className="py-2 text-start">Source</th>
                  <th className="py-2 text-start">Résumé</th>
                  <th className="py-2 text-center">Statut</th>
                  <th className="py-2 text-end">Date</th>
                </tr>
              </thead>
              <tbody>
                {runs.map((run) => (
                  <tr key={run.id} className="border-b border-slate-100 last:border-0">
                    <td className="py-2.5 font-mono font-semibold text-slate-800">
                      {run.rule_key}
                    </td>
                    <td className="py-2.5">
                      <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-bold uppercase text-slate-600">
                        {run.trigger_source}
                      </span>
                    </td>
                    <td className="py-2.5 text-slate-700">{run.summary}</td>
                    <td className="py-2.5 text-center">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          run.status === "success"
                            ? "bg-emerald-50 text-emerald-700"
                            : "bg-rose-50 text-rose-700"
                        }`}
                      >
                        {run.status}
                      </span>
                    </td>
                    <td className="py-2.5 text-end text-slate-400">
                      {new Date(run.created_at).toLocaleString("fr-FR")}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
