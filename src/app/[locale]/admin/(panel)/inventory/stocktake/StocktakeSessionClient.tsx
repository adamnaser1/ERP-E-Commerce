"use client";

import { useState, useEffect, useRef, useTransition, useCallback } from "react";
import { Link, useRouter } from "@/i18n/navigation";
import { formatMillimes } from "@/lib/money";
import { recordStocktakeCountAction, closeStocktakeAction } from "../actions";

export interface VariantInventoryData {
  variantId: string;
  productName: string;
  variantLabel: string;
  sku: string | null;
  barcode: string | null;
  systemStock: number;
  countedStock: number;
  avgCostMillimes: number;
  note: string | null;
}

interface Props {
  sessionId: string;
  sessionName: string;
  locationName: string;
  status: "open" | "closed";
  variants: VariantInventoryData[];
  locale: string;
}

// Sound feedback helper using Web Audio API
function playScanBeep(success = true) {
  try {
    const AudioContext = window.AudioContext || (window as unknown as { webkitAudioContext: typeof window.AudioContext }).webkitAudioContext;
    if (!AudioContext) return;
    const ctx = new AudioContext();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.type = "sine";
    osc.frequency.value = success ? 900 : 300;
    gain.gain.setValueAtTime(0.2, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.12);
    osc.start();
    osc.stop(ctx.currentTime + 0.12);
  } catch {
    // Audio context not allowed or failed, ignore silently
  }
}

export function StocktakeSessionClient({
  sessionId,
  sessionName,
  locationName,
  status,
  variants: initialVariants,
  locale,
}: Props) {
  const router = useRouter();
  const [variants, setVariants] = useState<VariantInventoryData[]>(initialVariants);
  const [search, setSearch] = useState("");
  const [filterMode, setFilterMode] = useState<"all" | "counted" | "diff">("all");
  const [isPending, startTransition] = useTransition();
  const [statusMessage, setStatusMessage] = useState<{ text: string; error?: boolean } | null>(null);

  // Camera scanner state
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  // USB / Keyboard scanner buffer
  const barcodeBuffer = useRef<string>("");
  const lastKeyTime = useRef<number>(0);

  const isOpen = status === "open";

  // Update a count in local state & DB
  const updateCount = useCallback((variantId: string, newCount: number, note?: string) => {
    if (!isOpen) return;
    const clamped = Math.max(0, newCount);

    setVariants((prev) =>
      prev.map((v) =>
        v.variantId === variantId ? { ...v, countedStock: clamped, note: note ?? v.note } : v
      )
    );

    startTransition(async () => {
      try {
        const fd = new FormData();
        fd.set("sessionId", sessionId);
        fd.set("variantId", variantId);
        fd.set("countedQty", String(clamped));
        if (note) fd.set("note", note);

        await recordStocktakeCountAction(fd);
        setStatusMessage({ text: "Comptage enregistré." });
      } catch (err: unknown) {
        setStatusMessage({ text: err instanceof Error ? err.message : "Erreur de comptage", error: true });
      }
    });
  }, [isOpen, sessionId]);

  // Handle scanned barcode
  const handleScannedCode = useCallback((barcode: string) => {
    const clean = barcode.trim();
    if (!clean) return;

    // Find matching variant by barcode or SKU
    const match = variants.find(
      (v) => (v.barcode && v.barcode.toLowerCase() === clean.toLowerCase()) ||
             (v.sku && v.sku.toLowerCase() === clean.toLowerCase())
    );

    if (match) {
      playScanBeep(true);
      const nextQty = (match.countedStock || 0) + 1;
      updateCount(match.variantId, nextQty);
      setStatusMessage({
        text: `✓ ${match.productName} (${match.variantLabel || "Défaut"}) : ${nextQty} compté(s)`,
      });
    } else {
      playScanBeep(false);
      setStatusMessage({
        text: `Code-barres [${clean}] non trouvé dans le catalogue de cette boutique.`,
        error: true,
      });
    }
  }, [variants, updateCount]);

  // Keyboard scanner listener (USB / Bluetooth barcode readers behave as rapid keyboard keystrokes)
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      // Don't intercept if user is typing in an input or textarea
      const target = e.target as HTMLElement;
      if (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT") {
        return;
      }

      const now = Date.now();
      const diff = now - lastKeyTime.current;
      lastKeyTime.current = now;

      if (e.key === "Enter") {
        if (barcodeBuffer.current.length >= 3) {
          handleScannedCode(barcodeBuffer.current);
        }
        barcodeBuffer.current = "";
        return;
      }

      // If keys are typed with very low latency (< 60ms between keys), it's a hardware scanner
      if (diff > 100) {
        barcodeBuffer.current = "";
      }

      if (e.key.length === 1) {
        barcodeBuffer.current += e.key;
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, handleScannedCode]);

  // Camera BarcodeDetector setup
  useEffect(() => {
    let animId: number;
    let detector: unknown;

    async function initCamera() {
      if (!cameraActive) return;
      try {
        setCameraError(null);
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: "environment" },
        });
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }

        // Check if BarcodeDetector is available
        const win = window as unknown as { BarcodeDetector?: new (options: { formats: string[] }) => { detect: (src: HTMLVideoElement) => Promise<{ rawValue: string }[]> } };
        if (win.BarcodeDetector) {
          detector = new win.BarcodeDetector({
            formats: ["ean_13", "ean_8", "code_128", "code_39", "upc_a", "upc_e", "qr_code"],
          });

          const scanFrame = async () => {
            if (videoRef.current && detector) {
              try {
                const barcodes = await (detector as { detect: (src: HTMLVideoElement) => Promise<{ rawValue: string }[]> }).detect(videoRef.current);
                if (barcodes.length > 0 && barcodes[0]?.rawValue) {
                  handleScannedCode(barcodes[0].rawValue);
                  // throttle scanning
                  await new Promise((r) => setTimeout(r, 900));
                }
              } catch {
                // Ignore detection frame error
              }
            }
            if (cameraActive) {
              animId = requestAnimationFrame(scanFrame);
            }
          };
          animId = requestAnimationFrame(scanFrame);
        } else {
          setCameraError("La détection automatique par caméra (BarcodeDetector) n'est pas supportée sur ce navigateur. Utilisez la saisie ou une douchette USB.");
        }
      } catch (err: unknown) {
        setCameraError(err instanceof Error ? err.message : "Impossible d'accéder à la caméra.");
        setCameraActive(false);
      }
    }

    if (cameraActive) {
      initCamera();
    } else {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
    }

    return () => {
      if (animId) cancelAnimationFrame(animId);
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
    };
  }, [cameraActive, handleScannedCode]);

  // Calculations
  const countedItems = variants.filter((v) => v.countedStock > 0);
  const diffItems = variants.filter((v) => v.countedStock !== v.systemStock);
  const totalDifferenceUnits = diffItems.reduce((acc, v) => acc + (v.countedStock - v.systemStock), 0);
  const totalFinancialImpact = diffItems.reduce(
    (acc, v) => acc + (v.countedStock - v.systemStock) * v.avgCostMillimes,
    0
  );

  const displayedVariants = variants.filter((v) => {
    if (filterMode === "counted" && v.countedStock === 0) return false;
    if (filterMode === "diff" && v.countedStock === v.systemStock) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      const m1 = v.productName.toLowerCase().includes(q);
      const m2 = v.variantLabel.toLowerCase().includes(q);
      const m3 = v.sku?.toLowerCase().includes(q) ?? false;
      const m4 = v.barcode?.toLowerCase().includes(q) ?? false;
      return m1 || m2 || m3 || m4;
    }
    return true;
  });

  const handleCloseSession = async () => {
    if (!window.confirm("Voulez-vous vraiment clôturer cette session ? Tous les écarts seront appliqués comme ajustements dans le registre de stock.")) {
      return;
    }

    startTransition(async () => {
      try {
        const fd = new FormData();
        fd.set("sessionId", sessionId);
        const res = await closeStocktakeAction(fd);
        setStatusMessage({
          text: `Session clôturée avec succès. ${res.adjustmentsCount} ajustement(s) généré(s).`,
        });
        router.refresh();
      } catch (err: unknown) {
        setStatusMessage({
          text: err instanceof Error ? err.message : "Erreur lors de la clôture",
          error: true,
        });
      }
    });
  };

  return (
    <div className="flex flex-col gap-6 animate-fade-in max-w-6xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs text-slate-500 mb-1">
            <Link href="/admin/inventory/stocktake" className="hover:text-primary transition">
              ← Toutes les sessions d&apos;inventaire
            </Link>
          </div>
          <div className="flex items-center gap-3">
            <h1 className="font-heading text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
              {sessionName}
            </h1>
            <span
              className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                isOpen ? "bg-amber-100 text-amber-800 animate-pulse" : "bg-slate-200 text-slate-700"
              }`}
            >
              {isOpen ? "Session Ouverte 📱" : "Clôturée ✓"}
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Emplacement : <strong className="text-slate-800">{locationName}</strong> — Douchette USB & Scanner smartphone actifs.
          </p>
        </div>

        {isOpen && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setCameraActive(!cameraActive)}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold shadow-2xs transition ${
                cameraActive
                  ? "bg-rose-600 text-white hover:bg-rose-700"
                  : "bg-slate-900 text-white hover:bg-slate-800"
              }`}
            >
              <span>📷</span>
              <span>{cameraActive ? "Désactiver Caméra" : "Scanner Caméra"}</span>
            </button>

            <button
              type="button"
              onClick={handleCloseSession}
              disabled={isPending}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold shadow-2xs hover:bg-emerald-700 transition disabled:opacity-50"
            >
              <span>✓</span>
              <span>Clôturer & Ajuster</span>
            </button>
          </div>
        )}
      </div>

      {/* Notification banner */}
      {statusMessage && (
        <div
          className={`flex items-center justify-between p-3.5 rounded-xl text-xs font-medium ${
            statusMessage.error
              ? "bg-rose-50 text-rose-700 border border-rose-200"
              : "bg-emerald-50 text-emerald-700 border border-emerald-200"
          }`}
        >
          <span>{statusMessage.text}</span>
          <button
            type="button"
            onClick={() => setStatusMessage(null)}
            className="text-slate-400 hover:text-slate-600 font-bold ml-4"
          >
            ✕
          </button>
        </div>
      )}

      {/* Camera Live View Box */}
      {cameraActive && (
        <div className="rounded-2xl border border-slate-200/80 bg-slate-950 p-4 shadow-lg text-white flex flex-col items-center">
          <div className="w-full max-w-sm aspect-video sm:aspect-square relative overflow-hidden rounded-xl bg-black flex items-center justify-center">
            <video
              ref={videoRef}
              playsInline
              muted
              className="w-full h-full object-cover"
            />
            {/* Viewfinder crosshairs */}
            <div className="absolute inset-x-8 inset-y-12 border-2 border-emerald-400/80 rounded-lg pointer-events-none animate-pulse" />
          </div>
          {cameraError ? (
            <p className="text-xs text-rose-400 mt-2 text-center">{cameraError}</p>
          ) : (
            <p className="text-xs text-slate-300 mt-2">
              Pointez la caméra vers le code-barres de l&apos;article. Bip sonore automatique.
            </p>
          )}
        </div>
      )}

      {/* KPI Stats Ribbon */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-2xs">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Articles Comptés
          </div>
          <div className="mt-1 text-2xl font-heading font-extrabold text-slate-900">
            {countedItems.length} / {variants.length}
          </div>
          <div className="text-[11px] text-slate-500">
            {Math.round((countedItems.length / (variants.length || 1)) * 100)}% du catalogue
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-2xs">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Articles avec Écart
          </div>
          <div className="mt-1 text-2xl font-heading font-extrabold text-amber-600">
            {diffItems.length}
          </div>
          <div className="text-[11px] text-slate-500">
            Différence compté vs système
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-2xs">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Écart Net en Unités
          </div>
          <div
            className={`mt-1 text-2xl font-heading font-extrabold ${
              totalDifferenceUnits >= 0 ? "text-emerald-600" : "text-rose-600"
            }`}
          >
            {totalDifferenceUnits > 0 ? `+${totalDifferenceUnits}` : totalDifferenceUnits}
          </div>
          <div className="text-[11px] text-slate-500">
            Balance des quantités
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-2xs">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Impact Financier (au PMP)
          </div>
          <div
            className={`mt-1 text-2xl font-heading font-extrabold ${
              totalFinancialImpact >= 0 ? "text-emerald-600" : "text-rose-600"
            }`}
          >
            {formatMillimes(totalFinancialImpact, locale)}
          </div>
          <div className="text-[11px] text-slate-500">
            Valeur nette valorisée au coût
          </div>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-3.5 rounded-2xl border border-slate-200/80 shadow-2xs">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setFilterMode("all")}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition ${
              filterMode === "all" ? "bg-slate-900 text-white" : "bg-slate-100 text-slate-600 hover:bg-slate-200"
            }`}
          >
            Tous ({variants.length})
          </button>
          <button
            type="button"
            onClick={() => setFilterMode("diff")}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition ${
              filterMode === "diff" ? "bg-slate-900 text-white" : "bg-slate-100 text-slate-600 hover:bg-slate-200"
            }`}
          >
            Avec Écart ({diffItems.length})
          </button>
          <button
            type="button"
            onClick={() => setFilterMode("counted")}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition ${
              filterMode === "counted" ? "bg-slate-900 text-white" : "bg-slate-100 text-slate-600 hover:bg-slate-200"
            }`}
          >
            Comptés ({countedItems.length})
          </button>
        </div>

        <div className="flex items-center gap-2">
          <input
            type="text"
            placeholder="Rechercher ou scanner code..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && search.trim()) {
                handleScannedCode(search);
                setSearch("");
              }
            }}
            className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-primary w-64"
          />
        </div>
      </div>

      {/* Inventory Count Table */}
      <div className="overflow-x-auto rounded-2xl border border-slate-200/80 bg-white shadow-2xs">
        <table className="w-full text-left text-xs text-slate-600">
          <thead className="bg-slate-50/70 text-[11px] font-bold uppercase tracking-wider text-slate-400 border-b border-slate-200/80">
            <tr>
              <th className="px-4 py-3.5">Article & Variante</th>
              <th className="px-4 py-3.5">Code-Barres / SKU</th>
              <th className="px-4 py-3.5 text-right">Stock Système</th>
              <th className="px-4 py-3.5 text-center">Quantité Comptée</th>
              <th className="px-4 py-3.5 text-right">Écart (Delta)</th>
              <th className="px-4 py-3.5 text-right">Coût PMP</th>
              <th className="px-4 py-3.5 text-right">Impact Financier</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {displayedVariants.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-12 text-center text-slate-400">
                  Aucun article correspondant aux filtres.
                </td>
              </tr>
            ) : (
              displayedVariants.map((item) => {
                const diff = item.countedStock - item.systemStock;
                const impact = diff * item.avgCostMillimes;
                const hasDiff = diff !== 0;

                return (
                  <tr
                    key={item.variantId}
                    className={`hover:bg-slate-50/60 transition ${
                      hasDiff ? "bg-amber-50/30" : ""
                    }`}
                  >
                    <td className="px-4 py-3 font-medium text-slate-900">
                      <div className="font-semibold">{item.productName}</div>
                      {item.variantLabel && (
                        <div className="text-[11px] text-slate-400">{item.variantLabel}</div>
                      )}
                    </td>

                    <td className="px-4 py-3 font-mono text-[11px]">
                      <div>{item.barcode || "—"}</div>
                      {item.sku && <div className="text-slate-400">{item.sku}</div>}
                    </td>

                    <td className="px-4 py-3 text-right font-mono font-medium text-slate-700">
                      {item.systemStock}
                    </td>

                    <td className="px-4 py-3 text-center">
                      {isOpen ? (
                        <div className="inline-flex items-center justify-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => updateCount(item.variantId, item.countedStock - 1)}
                            className="w-7 h-7 flex items-center justify-center rounded-lg bg-slate-100 text-slate-700 hover:bg-slate-200 font-bold text-sm active:scale-95 transition"
                          >
                            −
                          </button>
                          <input
                            type="number"
                            min="0"
                            value={item.countedStock}
                            onChange={(e) => updateCount(item.variantId, Number(e.target.value))}
                            className="w-16 text-center font-mono font-bold text-slate-900 rounded-lg border border-slate-200 py-1 text-xs focus:ring-2 focus:ring-primary"
                          />
                          <button
                            type="button"
                            onClick={() => updateCount(item.variantId, item.countedStock + 1)}
                            className="w-7 h-7 flex items-center justify-center rounded-lg bg-slate-900 text-white hover:bg-slate-800 font-bold text-sm active:scale-95 transition"
                          >
                            +
                          </button>
                        </div>
                      ) : (
                        <span className="font-mono font-bold text-slate-900">
                          {item.countedStock}
                        </span>
                      )}
                    </td>

                    <td className="px-4 py-3 text-right">
                      {diff === 0 ? (
                        <span className="text-slate-400 font-mono">0</span>
                      ) : (
                        <span
                          className={`font-mono font-bold text-xs ${
                            diff > 0 ? "text-emerald-600" : "text-rose-600"
                          }`}
                        >
                          {diff > 0 ? `+${diff}` : diff}
                        </span>
                      )}
                    </td>

                    <td className="px-4 py-3 text-right text-slate-600">
                      {item.avgCostMillimes > 0
                        ? formatMillimes(item.avgCostMillimes, locale)
                        : "—"}
                    </td>

                    <td className="px-4 py-3 text-right font-mono font-semibold">
                      {impact === 0 ? (
                        <span className="text-slate-400">0.000 TND</span>
                      ) : (
                        <span className={impact > 0 ? "text-emerald-600" : "text-rose-600"}>
                          {formatMillimes(impact, locale)}
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

