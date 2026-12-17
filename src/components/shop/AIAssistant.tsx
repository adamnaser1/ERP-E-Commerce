"use client";
import { useState, useRef, useEffect } from "react";
import { Link } from "@/i18n/navigation";
import { formatMillimes } from "@/lib/money";

type Message = {
  id: string;
  sender: "user" | "ai";
  text: string;
  products?: {
    id: string;
    name: string;
    slug: string;
    image: string | null;
    minPrice: number;
    inStock: boolean;
  }[];
};

export function AIAssistant({
  shopName,
  currency = "TND",
  locale = "fr",
}: {
  shopName: string;
  currency?: string;
  locale?: string;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState<Message[]>([
    {
      id: "welcome",
      sender: "ai",
      text: `Bonjour et bienvenue chez ${shopName} ! Je suis votre conseiller styliste virtuel. Comment puis-je vous aider aujourd'hui ?`,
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

  const quickPrompts = [
    "Nouveautés de saison",
    "Robes & Tenues",
    "Vestiaire Homme",
    "Privilège VIP −5%",
    "Délais de livraison",
  ];

  const sendMessage = async (textToSend: string) => {
    const text = textToSend.trim();
    if (!text || loading) return;

    const userMsg: Message = { id: `u-${Date.now()}`, sender: "user", text };
    setMessages((prev) => [...prev, userMsg]);
    setInput("");
    setLoading(true);

    try {
      const res = await fetch("/api/shop-ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: text, locale }),
      });
      const data = await res.json();
      const aiMsg: Message = {
        id: `ai-${Date.now()}`,
        sender: "ai",
        text: data.reply || "Je suis à votre disposition pour toute question sur nos articles !",
        products: data.products,
      };
      setMessages((prev) => [...prev, aiMsg]);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: `ai-${Date.now()}`,
          sender: "ai",
          text: "Je suis temporairement indisponible, mais n'hésitez pas à parcourir notre catalogue d'articles d'exception !",
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      {/* Floating Trigger Button */}
      <aside aria-label="Conseiller IA" className="fixed bottom-20 end-4 md:bottom-6 md:end-6 z-40">
        <button
          type="button"
          onClick={() => setIsOpen((prev) => !prev)}
          className="group relative flex items-center gap-2.5 rounded-full bg-neutral-900 border border-neutral-700/80 p-2.5 sm:px-4 sm:py-2.5 text-white shadow-xl transition-all duration-300 hover:bg-black hover:scale-105 active:scale-95"
          title="Discuter avec le styliste virtuel"
        >
          <div className="relative flex size-6 items-center justify-center rounded-full bg-white text-neutral-900 text-xs font-serif shadow-xs">
            <span>✦</span>
            <span className="absolute -top-0.5 -right-0.5 size-2 rounded-full bg-emerald-500 ring-2 ring-neutral-900" />
          </div>
          <div className="hidden sm:flex flex-col text-start">
            <span className="text-xs font-semibold tracking-wider uppercase text-neutral-100">Styliste Privé</span>
            <span className="text-[10px] text-neutral-400 font-medium">Conseil en direct</span>
          </div>
        </button>
      </aside>

      {/* Floating Chat Modal */}
      {isOpen && (
        <div className="fixed bottom-20 end-4 sm:end-6 z-50 flex h-[520px] w-[92vw] sm:w-[380px] flex-col overflow-hidden rounded-2xl border border-neutral-200 bg-white shadow-2xl animate-fade-in">
          {/* Header */}
          <div className="flex items-center justify-between border-b border-neutral-800 bg-neutral-950 px-5 py-4 text-white">
            <div className="flex items-center gap-3">
              <div className="flex size-8 items-center justify-center rounded-lg bg-white text-neutral-950 text-xs font-serif shadow-sm">
                ✦
              </div>
              <div>
                <h3 className="font-heading text-xs font-bold tracking-widest uppercase text-white">
                  Styliste · {shopName}
                </h3>
                <p className="flex items-center gap-1.5 text-[10px] text-neutral-400 font-medium tracking-wide uppercase">
                  <span className="size-1.5 rounded-full bg-emerald-400" />
                  Disponible pour vous conseiller
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setIsOpen(false)}
              className="flex size-7 items-center justify-center rounded-full bg-white/10 text-white/80 transition hover:bg-white/20 hover:text-white"
            >
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <line x1="18" y1="6" x2="6" y2="18" />
                <line x1="6" y1="6" x2="18" y2="18" />
              </svg>
            </button>
          </div>

          {/* Quick Suggestions Chips */}
          <div className="flex gap-1.5 overflow-x-auto p-2.5 bg-slate-50 border-b border-slate-100 no-scrollbar">
            {quickPrompts.map((prompt) => (
              <button
                key={prompt}
                type="button"
                onClick={() => sendMessage(prompt)}
                className="shrink-0 rounded-full border border-slate-200 bg-white px-3 py-1 text-[11px] font-medium text-slate-700 transition hover:border-slate-900 hover:bg-slate-900 hover:text-white active:scale-95 shadow-2xs"
              >
                {prompt}
              </button>
            ))}
          </div>

          {/* Message Thread */}
          <div ref={scrollRef} className="flex-1 overflow-y-auto p-4 space-y-3.5 bg-slate-50/50">
            {messages.map((m) => (
              <div
                key={m.id}
                className={`flex flex-col ${m.sender === "user" ? "items-end" : "items-start"}`}
              >
                <div
                  className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed ${
                    m.sender === "user"
                      ? "bg-slate-950 text-white rounded-br-xs shadow-xs"
                      : "bg-white text-slate-800 border border-slate-200/80 rounded-bl-xs shadow-xs"
                  }`}
                >
                  <p>{m.text}</p>
                </div>

                {/* Embedded Product Recommendations */}
                {m.products && m.products.length > 0 && (
                  <div className="mt-2.5 flex flex-col gap-2 w-full max-w-[90%]">
                    {m.products.map((p) => (
                      <Link
                        key={p.id}
                        href={`/products/${p.slug}`}
                        onClick={() => setIsOpen(false)}
                        className="group flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-2.5 shadow-2xs transition hover:border-slate-400 hover:shadow-md"
                      >
                        {p.image ? (
                          <img
                            src={p.image}
                            alt={p.name}
                            className="size-12 rounded-xl object-cover shrink-0"
                          />
                        ) : (
                          <div className="size-12 rounded-xl bg-slate-100 flex items-center justify-center text-xs font-bold text-slate-400 shrink-0">
                            PROD
                          </div>
                        )}
                        <div className="flex-1 min-w-0">
                          <p className="font-heading text-xs font-bold text-slate-900 truncate group-hover:text-amber-600 transition-colors">
                            {p.name}
                          </p>
                          <p className="text-[11px] font-semibold text-slate-800 mt-0.5">
                            {formatMillimes(p.minPrice, locale, currency)}
                          </p>
                        </div>
                        <span className="text-xs text-slate-400 group-hover:translate-x-0.5 group-hover:text-slate-900 transition-all pe-1">
                          →
                        </span>
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            ))}

            {loading && (
              <div className="flex items-center gap-2 rounded-2xl bg-white border border-slate-200 px-3.5 py-2 text-xs text-slate-500 w-fit">
                <span className="size-2 rounded-full bg-amber-500 animate-ping" />
                <span>Le styliste réfléchit…</span>
              </div>
            )}
          </div>

          {/* Input Bar */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendMessage(input);
            }}
            className="flex items-center gap-2 border-t border-slate-200 bg-white p-3"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Posez votre question…"
              className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs text-slate-800 placeholder-slate-400 focus:bg-white focus:border-slate-900 focus:outline-none"
            />
            <button
              type="submit"
              disabled={!input.trim() || loading}
              className="flex size-9 items-center justify-center rounded-xl bg-slate-950 text-white transition hover:bg-slate-800 disabled:opacity-40 active:scale-95"
            >
              ↑
            </button>
          </form>
        </div>
      )}
    </>
  );
}

