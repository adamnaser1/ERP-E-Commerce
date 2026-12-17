"use client";
import { useState, useRef, useEffect } from "react";
import { useLocale } from "next-intl";
import { usePathname } from "@/i18n/navigation";
import { executeAiAction, ExecuteAiActionResult } from "@/app/api/admin-ai/actions";

export interface ActionProposal {
  type:
    | "create_promotion"
    | "toggle_promotion"
    | "adjust_stock"
    | "advance_order"
    | "cancel_order"
    | "mark_order_paid"
    | "update_shipping_threshold"
    | "update_shipping_fee"
    | "update_product_description"
    | "update_product_price"
    | "update_product_status";
  title: string;
  summary: string;
  details: Record<string, string | number>;
  payload: Record<string, any>;
}

type Message = {
  id: string;
  sender: "user" | "ai";
  text: string;
  actionProposal?: ActionProposal;
  actionStatus?: "pending" | "executing" | "executed" | "cancelled";
  actionResult?: string;
  time: string;
};

export function AdminAIAssistant({ shopName }: { shopName: string }) {
  const locale = useLocale();
  const pathname = usePathname();
  const isAr = locale === "ar";
  const isEn = locale === "en";
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState<Message[]>([
    {
      id: "welcome",
      sender: "ai",
      text: `Bonjour ! Je suis votre **Co-pilote IA Exécutif** pour **${shopName}**.\n\nJe suis connecté en direct à votre catalogue, vos stocks, vos commandes et vos règles de livraison.\n\nPosez-moi une question ou demandez-moi une action (création de promotion, réapprovisionnement, tarifs de livraison). Chaque modification vous sera soumise pour validation avant exécution.`,
      time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
    },
  ]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (isOpen) {
      scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
    }
  }, [messages, isOpen]);

  useEffect(() => {
    const toggle = () => setIsOpen((v) => !v);
    window.addEventListener("fa:toggle-ai", toggle);
    return () => window.removeEventListener("fa:toggle-ai", toggle);
  }, []);

  const quickPrompts = [
    { label: "📦 Commandes en attente", query: "Montre-moi les commandes en attente" },
    { label: "⚠️ Stock critique", query: "Quels produits sont en rupture de stock ou stock faible ?" },
    { label: "🎟️ Code promo -15%", query: "Crée un code promo SOLDE15 de -15%" },
    { label: "🚚 Livraison dès 120 DT", query: "Mets la livraison gratuite à partir de 120 DT" },
    { label: "📊 Bilan ventes", query: "Donne-moi le bilan des ventes, visiteurs et conversion" },
  ];

  const sendMessage = async (textToSend: string) => {
    const text = textToSend.trim();
    if (!text || loading) return;

    const userTime = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    const userMsg: Message = { id: `u-${Date.now()}`, sender: "user", text, time: userTime };
    setMessages((prev) => [...prev, userMsg]);
    setInput("");
    setLoading(true);

    try {
      const res = await fetch("/api/admin-ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: text }),
      });
      const data = await res.json();
      const aiTime = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

      const aiMsg: Message = {
        id: `ai-${Date.now()}`,
        sender: "ai",
        text: data.reply || "Je suis à vos côtés pour gérer et développer votre boutique !",
        actionProposal: data.actionProposal,
        actionStatus: data.actionProposal ? "pending" : undefined,
        time: aiTime,
      };
      setMessages((prev) => [...prev, aiMsg]);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: `ai-${Date.now()}`,
          sender: "ai",
          text: "Une erreur est survenue lors de la communication avec l'assistant.",
          time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const handleConfirmAction = async (msgId: string, proposal: ActionProposal) => {
    setMessages((prev) =>
      prev.map((m) => (m.id === msgId ? { ...m, actionStatus: "executing" } : m))
    );

    try {
      const result: ExecuteAiActionResult = await executeAiAction(proposal.type, proposal.payload);

      setMessages((prev) =>
        prev.map((m) => {
          if (m.id === msgId) {
            return {
              ...m,
              actionStatus: result.ok ? "executed" : "pending",
              actionResult: result.message,
            };
          }
          return m;
        })
      );

      // Add AI confirmation follow-up
      if (result.ok) {
        setMessages((prev) => [
          ...prev,
          {
            id: `ai-done-${Date.now()}`,
            sender: "ai",
            text: `✅ **Confirmation :** ${result.message}\n\n*L'opération a été tracée dans le journal d'audit de sécurité.*`,
            time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
          },
        ]);
      }
    } catch (err: any) {
      setMessages((prev) =>
        prev.map((m) => {
          if (m.id === msgId) {
            return {
              ...m,
              actionStatus: "pending",
              actionResult: `Erreur: ${err?.message || "Échec de l'exécution"}`,
            };
          }
          return m;
        })
      );
    }
  };

  const handleCancelAction = (msgId: string) => {
    setMessages((prev) =>
      prev.map((m) => (m.id === msgId ? { ...m, actionStatus: "cancelled" } : m))
    );
  };

  // Never cover the POS checkout button on POS pages (checked after all hooks)
  if (pathname.startsWith("/admin/pos")) {
    return null;
  }

  return (
    <>
      {/* Floating Trigger Button in Admin bottom right */}
      <aside aria-label="Co-pilote IA Administrateur" className="fixed bottom-6 end-6 z-40" data-tour="ai-copilot">
        <button
          type="button"
          onClick={() => setIsOpen((prev) => !prev)}
          className="group relative flex items-center gap-3 rounded-2xl bg-gradient-to-r from-slate-900 to-slate-800 px-4 py-3 text-white shadow-2xl ring-2 ring-primary/30 transition-all duration-300 hover:scale-105 hover:shadow-primary/20 active:scale-95"
          title="Ouvrir le co-pilote IA Administrateur"
        >
          <div className="relative flex size-7 items-center justify-center rounded-xl bg-primary text-on-primary font-bold text-sm shadow-inner">
            🤖
            <span className="absolute -top-1 -right-1 size-2.5 rounded-full bg-emerald-400 ring-2 ring-slate-900 animate-pulse" />
          </div>
          <div className="flex flex-col text-start">
            <span className="text-xs font-bold tracking-tight text-white flex items-center gap-1.5">
              {isAr ? "المساعد الذكي" : isEn ? "AI Co-pilot" : "Co-pilote IA"}
              <span className="rounded-full bg-primary/20 px-1.5 py-0.2 text-[9px] font-bold text-primary-200">
                {isAr ? "إدارة" : "ADMIN"}
              </span>
            </span>
            <span className="text-[10px] text-slate-300 font-medium">
              {isAr ? "متصل بالمتجر" : isEn ? "Store connected" : "Boutique connectée"}
            </span>
          </div>
        </button>
      </aside>

      {/* Floating Drawer Modal */}
      {isOpen && (
        <div className="fixed bottom-22 end-4 sm:end-6 z-50 flex h-[620px] max-h-[85vh] w-[95vw] sm:w-[480px] flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl animate-fade-in">
          {/* Header */}
          <div className="flex items-center justify-between border-b border-slate-800 bg-slate-950 px-5 py-4 text-white">
            <div className="flex items-center gap-3">
              <div className="flex size-9 items-center justify-center rounded-xl bg-primary text-on-primary text-base font-bold shadow-md">
                🤖
              </div>
              <div>
                <h3 className="font-heading text-sm font-bold tracking-tight text-white flex items-center gap-2">
                  Co-pilote IA · {shopName}
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-semibold text-emerald-400">
                    <span className="size-1.5 rounded-full bg-emerald-400 animate-pulse" />
                    En direct
                  </span>
                </h3>
                <p className="text-[11px] text-slate-400">
                  Assistant Stratégique & Exécution sécurisée
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setIsOpen(false)}
              className="flex size-8 items-center justify-center rounded-full bg-white/10 text-xs text-white/80 transition hover:bg-white/20 hover:text-white"
            >
              ✕
            </button>
          </div>

          {/* Quick Suggestions Chips */}
          <div className="flex gap-2 overflow-x-auto p-2.5 bg-slate-50 border-b border-slate-200 no-scrollbar">
            {quickPrompts.map((p) => (
              <button
                key={p.label}
                type="button"
                onClick={() => sendMessage(p.query)}
                className="shrink-0 inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-[11px] font-semibold text-slate-700 transition hover:border-slate-900 hover:bg-slate-900 hover:text-white active:scale-95 shadow-2xs"
              >
                {p.label}
              </button>
            ))}
          </div>

          {/* Messages Container */}
          <div ref={scrollRef} className="flex-1 overflow-y-auto p-4 space-y-4 bg-slate-50/60">
            {messages.map((m) => (
              <div
                key={m.id}
                className={`flex flex-col ${m.sender === "user" ? "items-end" : "items-start"}`}
              >
                <div
                  className={`max-w-[92%] rounded-2xl p-4 text-xs leading-relaxed ${
                    m.sender === "user"
                      ? "bg-slate-900 text-white rounded-br-xs shadow-md"
                      : "bg-white text-slate-800 border border-slate-200 rounded-bl-xs shadow-sm"
                  }`}
                >
                  <p className="whitespace-pre-line">{m.text}</p>

                  {/* HUMAN CONFIRMATION CARD FOR ACTION PROPOSALS */}
                  {m.actionProposal && (
                    <div className="mt-3.5 rounded-xl border-2 border-amber-300 bg-amber-50/80 p-3.5 text-slate-900 shadow-xs space-y-3">
                      <div className="flex items-center justify-between border-b border-amber-200/80 pb-2">
                        <div className="flex items-center gap-1.5 font-bold text-amber-950 text-xs">
                          <span>🛡️</span>
                          <span>Validation Humaine Requise</span>
                        </div>
                        <span className="rounded-md bg-amber-200 px-2 py-0.5 text-[10px] font-black uppercase tracking-wider text-amber-900">
                          {m.actionProposal.type}
                        </span>
                      </div>

                      <div>
                        <h4 className="font-bold text-xs text-slate-950">
                          {m.actionProposal.title}
                        </h4>
                        <p className="text-[11px] text-slate-700 mt-0.5">
                          {m.actionProposal.summary}
                        </p>
                      </div>

                      {/* Details Table */}
                      <div className="rounded-lg bg-white/90 p-2 border border-amber-200/60 space-y-1">
                        {Object.entries(m.actionProposal.details).map(([k, v]) => (
                          <div key={k} className="flex items-center justify-between text-[11px]">
                            <span className="text-slate-500 font-medium">{k} :</span>
                            <span className="font-bold text-slate-900">{v}</span>
                          </div>
                        ))}
                      </div>

                      {/* Action Result / Feedback */}
                      {m.actionResult && (
                        <p
                          className={`text-[11px] font-semibold ${
                            m.actionStatus === "executed" ? "text-emerald-700" : "text-red-600"
                          }`}
                        >
                          {m.actionResult}
                        </p>
                      )}

                      {/* Control Buttons */}
                      <div className="flex items-center gap-2 pt-1">
                        {m.actionStatus === "pending" && (
                          <>
                            <button
                              type="button"
                              onClick={() => handleConfirmAction(m.id, m.actionProposal!)}
                              className="flex-1 rounded-xl bg-emerald-600 px-3.5 py-2 font-bold text-white shadow-xs hover:bg-emerald-700 active:scale-95 transition text-[11px] flex items-center justify-center gap-1.5"
                            >
                              <span>✅</span>
                              <span>Confirmer & Exécuter</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleCancelAction(m.id)}
                              className="rounded-xl border border-slate-300 bg-white px-3 py-2 font-semibold text-slate-700 hover:bg-slate-100 active:scale-95 transition text-[11px]"
                            >
                              Annuler
                            </button>
                          </>
                        )}

                        {m.actionStatus === "executing" && (
                          <div className="flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 py-2 text-white text-[11px] font-bold">
                            <span className="size-3 rounded-full border-2 border-white border-t-transparent animate-spin" />
                            <span>Exécution sécurisée en cours…</span>
                          </div>
                        )}

                        {m.actionStatus === "executed" && (
                          <div className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-100 py-1.5 text-emerald-800 text-[11px] font-bold border border-emerald-300">
                            <span>✅ Action exécutée et enregistrée</span>
                          </div>
                        )}

                        {m.actionStatus === "cancelled" && (
                          <div className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-slate-100 py-1.5 text-slate-500 text-[11px] font-semibold">
                            <span>✕ Action annulée par l'administrateur</span>
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  <div className="mt-1 text-[10px] opacity-50 text-right">{m.time}</div>
                </div>
              </div>
            ))}

            {loading && (
              <div className="flex items-center gap-2.5 rounded-2xl bg-white border border-slate-200 px-4 py-2.5 text-xs text-slate-600 w-fit shadow-xs">
                <span className="size-2 rounded-full bg-primary animate-ping" />
                <span className="font-medium">Le co-pilote analyse les données en direct…</span>
              </div>
            )}
          </div>

          {/* Input Box */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendMessage(input);
            }}
            className="flex items-center gap-2 border-t border-slate-200 bg-white p-3.5"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Demandez une analyse, un code promo, un ajustement de stock…"
              className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-800 placeholder-slate-400 focus:bg-white focus:border-slate-900 focus:outline-none transition shadow-inner"
            />
            <button
              type="submit"
              disabled={!input.trim() || loading}
              className="flex size-10 items-center justify-center rounded-xl bg-slate-900 text-white font-bold transition hover:bg-slate-800 disabled:opacity-40 active:scale-95 shadow-md"
              title="Envoyer"
            >
              ↑
            </button>
          </form>
        </div>
      )}
    </>
  );
}
