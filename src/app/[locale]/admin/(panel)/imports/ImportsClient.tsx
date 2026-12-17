"use client";
import { useState, useTransition } from "react";
import { previewCsvAction, executeCsvImportAction } from "./actions";
import type { CsvEntityType, CsvPreviewResult, CsvImportResult } from "@/lib/erp/csv-import";

export function ImportsClient() {
  const [entityType, setEntityType] = useState<CsvEntityType>("products");
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<CsvPreviewResult | null>(null);
  const [rawText, setRawText] = useState<string>("");
  const [importResult, setImportResult] = useState<CsvImportResult | null>(null);
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    if (f) {
      setFile(f);
      setPreview(null);
      setImportResult(null);
      setMsg(null);
    }
  }

  function handlePreview(e: React.FormEvent) {
    e.preventDefault();
    if (!file) return;

    const fd = new FormData();
    fd.append("entityType", entityType);
    fd.append("file", file);

    start(async () => {
      const res = await previewCsvAction(fd);
      if (res.ok && res.preview) {
        setPreview(res.preview);
        setRawText(res.rawText || "");
      } else {
        setMsg({ type: "err", text: res.error || "Impossible d'analyser le fichier." });
      }
    });
  }

  function handleExecute() {
    if (!rawText) return;

    start(async () => {
      const res = await executeCsvImportAction({
        entityType,
        csvText: rawText,
      });

      if (res.ok && res.result) {
        setImportResult(res.result);
        setMsg({
          type: "ok",
          text: `Import terminé : ${res.result.importedCount} enregistrement(s) importé(s).`,
        });
      } else {
        setMsg({ type: "err", text: "Erreur lors de l'exécution de l'import." });
      }
    });
  }

  return (
    <div className="space-y-8 max-w-4xl">
      <div>
        <h1 className="font-heading text-2xl font-bold tracking-tight">Outil d&apos;Importation CSV</h1>
        <p className="mt-1 text-sm text-neutral-500">
          Importez vos catalogues de produits, stocks ou listes de clients en masse avec validation en amont.
        </p>
      </div>

      {msg && (
        <div
          className={`rounded-xl px-4 py-3 text-xs font-semibold border ${
            msg.type === "ok" ? "bg-emerald-50 text-emerald-800 border-emerald-200" : "bg-rose-50 text-rose-800 border-rose-200"
          }`}
        >
          {msg.text}
        </div>
      )}

      {/* Upload card */}
      <div className="rounded-2xl border border-neutral-200 bg-white p-6 shadow-xs space-y-6">
        <form onSubmit={handlePreview} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-neutral-700 mb-1.5">
                Type de données
              </label>
              <select
                value={entityType}
                onChange={(e) => {
                  setEntityType(e.target.value as CsvEntityType);
                  setPreview(null);
                  setImportResult(null);
                }}
                className="w-full rounded-xl border border-neutral-200 bg-neutral-50 px-3.5 py-2.5 text-xs text-neutral-900 focus:bg-white focus:outline-none"
              >
                <option value="products">Produits & Stock (Catalogue)</option>
                <option value="customers">Clients (Carnet d&apos;adresses)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-neutral-700 mb-1.5">
                Fichier CSV
              </label>
              <input
                type="file"
                accept=".csv,text/csv"
                required
                onChange={handleFileChange}
                className="w-full rounded-xl border border-neutral-200 bg-neutral-50 px-3.5 py-2 text-xs text-neutral-700 file:mr-3 file:rounded-lg file:border-0 file:bg-neutral-900 file:px-3 file:py-1 file:text-xs file:font-semibold file:text-white"
              />
            </div>
          </div>

          <div className="flex gap-3 pt-2">
            <button
              type="submit"
              disabled={pending || !file}
              className="rounded-xl bg-neutral-900 px-5 py-2.5 text-xs font-bold uppercase tracking-wider text-white hover:bg-neutral-800 transition disabled:opacity-50"
            >
              {pending ? "Analyse en cours…" : "Analyser le fichier (Simulation)"}
            </button>
          </div>
        </form>

        {/* CSV Format guidance */}
        <div className="rounded-xl bg-neutral-50 border border-neutral-100 p-4 text-xs text-neutral-600 space-y-1">
          <p className="font-bold uppercase tracking-wider text-neutral-800">Format attendu :</p>
          {entityType === "products" ? (
            <p className="font-mono text-[11px] text-neutral-700">
              name, price_tnd, stock, sku, tva_rate, description
            </p>
          ) : (
            <p className="font-mono text-[11px] text-neutral-700">
              full_name, phone, email, address, city
            </p>
          )}
          <p className="text-[11px] text-neutral-400">Séparateurs acceptés : virgule (,) ou point-virgule (;).</p>
        </div>
      </div>

      {/* Preview Section */}
      {preview && (
        <div className="rounded-2xl border border-neutral-200 bg-white p-6 shadow-xs space-y-5 animate-fade-in">
          <div className="flex items-center justify-between border-b border-neutral-100 pb-4">
            <div>
              <h3 className="text-sm font-bold uppercase tracking-wide text-neutral-900">
                Aperçu de la simulation
              </h3>
              <p className="text-xs text-neutral-500 mt-0.5">
                {preview.totalRows} ligne(s) détectée(s) &bull;{" "}
                <span className="font-semibold text-emerald-600">{preview.validRows} valide(s)</span> &bull;{" "}
                <span className="font-semibold text-rose-600">{preview.errorRows} erreur(s)</span>
              </p>
            </div>

            {preview.validRows > 0 && !importResult && (
              <button
                type="button"
                onClick={handleExecute}
                disabled={pending}
                className="rounded-xl bg-emerald-600 px-5 py-2.5 text-xs font-bold uppercase tracking-wider text-white hover:bg-emerald-700 transition disabled:opacity-50"
              >
                {pending ? "Importation…" : `Valider et Importer (${preview.validRows} lignes) →`}
              </button>
            )}
          </div>

          {/* Errors list if any */}
          {preview.errors.length > 0 && (
            <div className="rounded-xl border border-rose-200 bg-rose-50/70 p-4 space-y-2">
              <p className="text-xs font-bold text-rose-800 uppercase tracking-wider">
                Erreurs détectées à corriger :
              </p>
              <ul className="list-disc pl-5 text-xs text-rose-700 space-y-1">
                {preview.errors.slice(0, 10).map((err, i) => (
                  <li key={i}>
                    Ligne {err.row} ({err.column}) : {err.message}
                  </li>
                ))}
                {preview.errors.length > 10 && (
                  <li>...et {preview.errors.length - 10} autre(s) erreur(s).</li>
                )}
              </ul>
            </div>
          )}

          {/* Table Preview */}
          {preview.preview.length > 0 && (
            <div className="overflow-x-auto rounded-xl border border-neutral-100">
              <table className="w-full text-xs">
                <thead className="bg-neutral-50 text-neutral-500 font-semibold uppercase tracking-wider">
                  <tr>
                    {preview.headers.map((h) => (
                      <th key={h} className="px-3.5 py-2.5 text-left border-b border-neutral-100">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-100">
                  {preview.preview.map((r, i) => (
                    <tr key={i} className="hover:bg-neutral-50/50">
                      {preview.headers.map((h) => (
                        <td key={h} className="px-3.5 py-2 text-neutral-700 font-mono text-[11px]">
                          {r[h] || "—"}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

