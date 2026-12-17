"use client";
import React, { useState, useMemo, useEffect, useRef } from "react";
import { Link } from "@/i18n/navigation";
import { formatMillimes } from "@/lib/money";
import {
  type Register,
  type CashSession,
  type PosProductItem,
  type CustomerCreditSummary,
  type PaymentMethod,
} from "@/lib/erp/pos-types";
import {
  openSessionAction,
  createSaleAction,
  holdTicketAction,
  deleteHeldTicketAction,
} from "./actions";
import { DenominationCounter } from "@/components/pos/DenominationCounter";
import { Receipt80mm, type ReceiptLineItem, type ReceiptPayment } from "@/components/pos/Receipt80mm";

interface Props {
  tenantId: string;
  storeName: string;
  register: Register;
  initialSession: CashSession | null;
  initialCatalog: PosProductItem[];
  categories: { id: string; name: string }[];
  customers: CustomerCreditSummary[];
  initialHeldTickets: Array<{ id: string; ticketName: string; customerId: string | null; items: unknown; createdAt: string }>;
  currentUser: { id: string; role: string };
}

interface CartItem {
  variantId: string;
  productId: string;
  productName: string;
  variantLabel: string;
  sku: string | null;
  priceMillimes: number;
  stock: number;
  qty: number;
}

export function PosTerminalClient({
  tenantId: _tenantId,
  storeName,
  register,
  initialSession,
  initialCatalog,
  categories,
  customers,
  initialHeldTickets,
  currentUser: _currentUser,
}: Props) {
  // Session State
  const [session, setSession] = useState<CashSession | null>(initialSession);
  const [isOpeningSession, setIsOpeningSession] = useState(!initialSession);
  const [openingFloat, setOpeningFloat] = useState(100_000); // 100 DT default float
  const [openingDenoms, setOpeningDenoms] = useState<Record<string, number>>({});
  const [sessionBusy, setSessionBusy] = useState(false);

  // Search & Filter State
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [barcodeBuffer, setBarcodeBuffer] = useState("");

  // Ticket Cart State
  const [cart, setCart] = useState<CartItem[]>([]);
  const [selectedCustomer, setSelectedCustomer] = useState<CustomerCreditSummary | null>(null);
  const [discountPercent, setDiscountPercent] = useState<number>(0);
  const [discountReason, setDiscountReason] = useState("");
  const [showDiscountModal, setShowDiscountModal] = useState(false);
  const [managerPin, setManagerPin] = useState("");

  // Held Tickets State
  const [heldTickets, setHeldTickets] = useState(initialHeldTickets);
  const [showHeldModal, setShowHeldModal] = useState(false);

  // Checkout & Payment State
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [payments, setPayments] = useState<Array<{ method: PaymentMethod; amountMillimes: number; reference?: string }>>([]);
  const [currentCashTendered, setCurrentCashTendered] = useState<number>(0);
  const [activePaymentMethod, setActivePaymentMethod] = useState<PaymentMethod>("cash");
  const [paymentBusy, setPaymentBusy] = useState(false);
  const [paymentError, setPaymentError] = useState<string | null>(null);

  // Sale Receipt Modal
  const [completedSale, setCompletedSale] = useState<{
    orderId: string;
    orderNumber: string;
    receiptNumber: string;
    totalTtcMillimes: number;
    changeDueMillimes: number;
    items: ReceiptLineItem[];
    payments: ReceiptPayment[];
    subtotalHtMillimes: number;
    taxMillimes: number;
    discountMillimes: number;
    date: string;
  } | null>(null);

  const barcodeInputRef = useRef<HTMLInputElement>(null);

  const money = (m: number) => formatMillimes(m, "fr", "TND");

  // Filter Catalog
  const filteredCatalog = useMemo(() => {
    return initialCatalog.filter((item) => {
      const matchCat = !selectedCategory || item.categoryId === selectedCategory;
      const q = searchQuery.toLowerCase().trim();
      const matchSearch =
        !q ||
        item.productName.toLowerCase().includes(q) ||
        (item.sku && item.sku.toLowerCase().includes(q)) ||
        (item.barcode && item.barcode.toLowerCase().includes(q)) ||
        item.variantLabel.toLowerCase().includes(q);
      return matchCat && matchSearch;
    });
  }, [initialCatalog, selectedCategory, searchQuery]);

  // Cart Calculations
  const subtotalTtc = useMemo(() => {
    return cart.reduce((sum, item) => sum + item.priceMillimes * item.qty, 0);
  }, [cart]);

  const discountMillimes = useMemo(() => {
    if (discountPercent <= 0) return 0;
    return Math.round((subtotalTtc * discountPercent) / 100);
  }, [subtotalTtc, discountPercent]);

  const finalTotalTtc = Math.max(0, subtotalTtc - discountMillimes);
  const subtotalHt = Math.round((finalTotalTtc * 100) / 119);
  const totalTax = finalTotalTtc - subtotalHt;

  // Payments in checkout modal
  const totalPaid = useMemo(() => {
    return payments.reduce((sum, p) => sum + p.amountMillimes, 0);
  }, [payments]);

  const remainingDue = Math.max(0, finalTotalTtc - totalPaid);
  const changeDue = Math.max(0, totalPaid - finalTotalTtc);

  // Handle Barcode Scanners (USB / Keyboard Emulation)
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
        return;
      }
      if (e.key === "Enter") {
        if (barcodeBuffer.trim().length > 2) {
          const matched = initialCatalog.find(
            (i) => i.barcode === barcodeBuffer.trim() || i.sku === barcodeBuffer.trim()
          );
          if (matched) {
            addToCart(matched);
          }
        }
        setBarcodeBuffer("");
      } else if (e.key.length === 1) {
        setBarcodeBuffer((prev) => prev + e.key);
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [barcodeBuffer, initialCatalog]);

  const addToCart = (product: PosProductItem) => {
    setCart((prev) => {
      const idx = prev.findIndex((i) => i.variantId === product.variantId);
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx].qty += 1;
        return copy;
      }
      return [
        ...prev,
        {
          variantId: product.variantId,
          productId: product.productId,
          productName: product.productName,
          variantLabel: product.variantLabel,
          sku: product.sku,
          priceMillimes: product.priceMillimes,
          stock: product.stock,
          qty: 1,
        },
      ];
    });
  };

  const updateQty = (variantId: string, delta: number) => {
    setCart((prev) => {
      return prev
        .map((item) => {
          if (item.variantId === variantId) {
            const nextQty = item.qty + delta;
            return nextQty > 0 ? { ...item, qty: nextQty } : null;
          }
          return item;
        })
        .filter(Boolean) as CartItem[];
    });
  };

  const removeFromCart = (variantId: string) => {
    setCart((prev) => prev.filter((i) => i.variantId !== variantId));
  };

  const clearCart = () => {
    setCart([]);
    setSelectedCustomer(null);
    setDiscountPercent(0);
    setDiscountReason("");
    setPayments([]);
    setCurrentCashTendered(0);
    setPaymentError(null);
  };

  // Open Session Handler
  const handleOpenSession = async () => {
    setSessionBusy(true);
    try {
      const res = await openSessionAction({
        registerId: register.id,
        openingFloatMillimes: openingFloat,
        denominations: openingDenoms,
      });
      if (!res.ok) throw new Error(res.error);

      setSession({
        id: res.sessionId!,
        tenantId: register.tenantId,
        registerId: register.id,
        openedBy: "Moi",
        openedAt: new Date().toISOString(),
        openingFloatMillimes: openingFloat,
        closedBy: null,
        closedAt: null,
        status: "open",
        expectedCashMillimes: openingFloat,
        countedCashMillimes: 0,
        differenceMillimes: 0,
        denominationCounts: openingDenoms,
        notes: null,
        managerApprovedBy: null,
        registerName: register.name,
      });
      setIsOpeningSession(false);
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "Erreur lors de l'ouverture de caisse");
    } finally {
      setSessionBusy(false);
    }
  };

  // Hold Ticket Handler
  const handleHoldTicket = async () => {
    if (cart.length === 0) return;
    const name = window.prompt("Nom du ticket en attente (ex: Client veste bleue):");
    if (!name) return;

    const res = await holdTicketAction({
      registerId: register.id,
      ticketName: name,
      customerId: selectedCustomer?.id,
      items: cart,
    });

    if (res.ok) {
      setHeldTickets((prev) => [
        {
          id: res.ticketId!,
          ticketName: name,
          customerId: selectedCustomer?.id || null,
          items: cart,
          createdAt: new Date().toISOString(),
        },
        ...prev,
      ]);
      clearCart();
    } else {
      alert(res.error);
    }
  };

  const handleResumeHeldTicket = async (ticket: typeof heldTickets[0]) => {
    if (cart.length > 0 && !window.confirm("Le ticket actuel sera remplacé. Continuer ?")) {
      return;
    }
    setCart(ticket.items as CartItem[]);
    if (ticket.customerId) {
      const cust = customers.find((c) => c.id === ticket.customerId);
      setSelectedCustomer(cust || null);
    }
    await deleteHeldTicketAction(ticket.id);
    setHeldTickets((prev) => prev.filter((t) => t.id !== ticket.id));
    setShowHeldModal(false);
  };

  // Add Payment Line to Split
  const handleAddPayment = (method: PaymentMethod, amount: number, ref?: string) => {
    if (amount <= 0) return;

    // Validate customer credit limit if method is credit
    if (method === "credit") {
      if (!selectedCustomer) {
        setPaymentError("Veuillez sélectionner un client pour un achat à crédit.");
        return;
      }
      const existingCreditInCart = payments
        .filter((p) => p.method === "credit")
        .reduce((sum, p) => sum + p.amountMillimes, 0);

      const nextDebt = selectedCustomer.currentCreditBalanceMillimes + existingCreditInCart + amount;
      if (selectedCustomer.creditLimitMillimes > 0 && nextDebt > selectedCustomer.creditLimitMillimes) {
        setPaymentError(
          `Ce montant dépasse le plafond autorisé (${money(selectedCustomer.creditLimitMillimes)}). Solde actuel : ${money(
            selectedCustomer.currentCreditBalanceMillimes
          )}.`
        );
        return;
      }
    }

    setPayments((prev) => [...prev, { method, amountMillimes: amount, reference: ref }]);
    setPaymentError(null);
  };

  // Finalize Sale
  const handleValidateSale = async () => {
    if (!session) {
      setPaymentError("Aucune session de caisse ouverte.");
      return;
    }
    if (totalPaid < finalTotalTtc) {
      setPaymentError(`Le montant encaissé est insuffisant. Reste dû : ${money(remainingDue)}`);
      return;
    }

    setPaymentBusy(true);
    setPaymentError(null);

    try {
      const res = await createSaleAction({
        registerId: register.id,
        sessionId: session.id,
        items: cart.map((i) => ({ variantId: i.variantId, qty: i.qty })),
        payments: payments,
        customerId: selectedCustomer?.id,
        discountMillimes: discountMillimes,
        discountReason: discountReason || undefined,
        managerApproved: discountPercent > 10 && managerPin === "1234",
      });

      if (!res.ok) throw new Error(res.error);

      // Prepare Receipt Modal
      setCompletedSale({
        orderId: res.sale!.orderId,
        orderNumber: res.sale!.orderNumber,
        receiptNumber: res.sale!.receiptNumber,
        totalTtcMillimes: res.sale!.totalTtcMillimes,
        changeDueMillimes: res.sale!.changeDueMillimes,
        items: cart.map((i) => ({
          productTitle: i.productName,
          variantLabel: i.variantLabel,
          qty: i.qty,
          unitPriceMillimes: i.priceMillimes,
          totalMillimes: i.priceMillimes * i.qty,
        })),
        payments: payments,
        subtotalHtMillimes: subtotalHt,
        taxMillimes: totalTax,
        discountMillimes: discountMillimes,
        date: new Date().toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" }),
      });

      setShowPaymentModal(false);
      clearCart();
    } catch (err: unknown) {
      setPaymentError(err instanceof Error ? err.message : "Erreur lors de l'encaissement.");
    } finally {
      setPaymentBusy(false);
    }
  };

  return (
    <div className="flex min-h-[calc(100dvh-4rem)] lg:h-[calc(100dvh-4rem)] flex-col bg-slate-100 lg:overflow-hidden select-none">
      {/* Top Navbar */}
      <header className="flex flex-wrap min-h-14 shrink-0 items-center justify-between gap-2 border-b border-slate-200 bg-white px-4 py-2 lg:py-0 shadow-2xs">
        <div className="flex items-center gap-3">
          <div className="flex size-9 items-center justify-center rounded-xl bg-slate-900 text-amber-400 font-bold shadow-xs">
            POS
          </div>
          <div>
            <h1 className="text-sm font-bold text-slate-900 leading-tight">
              {register.name} · <span className="text-primary">{register.locationName}</span>
            </h1>
            <div className="flex items-center gap-2 text-[11px] text-slate-500">
              <span className="inline-flex size-2 rounded-full bg-emerald-500 animate-pulse" />
              <span>{session ? `Session active depuis ${new Date(session.openedAt).toLocaleTimeString("fr-FR")}` : "Caisse Fermée"}</span>
            </div>
          </div>
        </div>

        {/* Quick Links */}
        <div className="flex flex-wrap items-center gap-2">
          {heldTickets.length > 0 && (
            <button
              onClick={() => setShowHeldModal(true)}
              className="flex items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-bold text-amber-900 shadow-2xs hover:bg-amber-100 transition active:scale-95 cursor-pointer"
            >
              <span>Tickets en attente</span>
              <span className="flex size-5 items-center justify-center rounded-full bg-amber-600 text-[10px] text-white">
                {heldTickets.length}
              </span>
            </button>
          )}

          <Link
            href="/admin/pos/sessions"
            className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-2xs hover:bg-slate-50 transition"
          >
            <span>Clôture & Sessions Z</span>
          </Link>

          <Link
            href="/admin/pos/credit"
            className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-2xs hover:bg-slate-50 transition"
          >
            <span>Carnet Crédit (Ájel)</span>
          </Link>
        </div>
      </header>

      {/* Main Terminal Grid: Catalog (Left) + Cart Ticket (Right) */}
      <div className="grid flex-1 grid-cols-1 lg:grid-cols-[1fr_380px] xl:grid-cols-[1fr_420px] lg:overflow-hidden">
        {/* Left: Product Catalog */}
        <div className="flex flex-col border-b lg:border-b-0 lg:border-r border-slate-200/80 bg-slate-50/50 lg:overflow-hidden">
          {/* Search & Categories Bar */}
          <div className="flex flex-col gap-2.5 border-b border-slate-200 bg-white p-3 shadow-2xs">
            <div className="relative">
              <input
                ref={barcodeInputRef}
                type="text"
                placeholder="Rechercher par nom, SKU ou scanner code-barres (F2)..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50/60 pl-10 pr-4 py-2.5 text-xs sm:text-sm text-slate-900 focus:border-primary focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary/20 transition"
              />
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
              >
                <circle cx="11" cy="11" r="8" />
                <line x1="21" y1="21" x2="16.65" y2="16.65" />
              </svg>
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery("")}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-400 hover:text-slate-600"
                >
                  ✕
                </button>
              )}
            </div>

            {/* Category Pills */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar text-xs">
              <button
                onClick={() => setSelectedCategory(null)}
                className={`rounded-xl px-3 py-1.5 font-bold whitespace-nowrap transition cursor-pointer ${
                  selectedCategory === null
                    ? "bg-slate-900 text-white shadow-xs"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                }`}
              >
                Tous ({initialCatalog.length})
              </button>
              {categories.map((cat) => (
                <button
                  key={cat.id}
                  onClick={() => setSelectedCategory(cat.id)}
                  className={`rounded-xl px-3 py-1.5 font-bold whitespace-nowrap transition cursor-pointer ${
                    selectedCategory === cat.id
                      ? "bg-slate-900 text-white shadow-xs"
                      : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                  }`}
                >
                  {cat.name}
                </button>
              ))}
            </div>
          </div>

          {/* Product Cards Grid */}
          <div className="flex-1 overflow-y-auto p-3 sm:p-4">
            {filteredCatalog.length === 0 ? (
              <div className="flex h-64 flex-col items-center justify-center text-center text-slate-400">
                <span className="text-3xl mb-2">🔍</span>
                <p className="text-sm font-semibold text-slate-600">Aucun article trouvé</p>
                <p className="text-xs">Essayez un autre mot-clé ou scannez un code-barres.</p>
              </div>
            ) : (
              <PosGroupedGrid
                items={filteredCatalog}
                onAdd={addToCart}
                money={money}
              />
            )}
          </div>
        </div>

        {/* Right: Tactile Ticket / Cart */}
        <div className="flex flex-col bg-white shadow-xl overflow-hidden">
          {/* Cart Header */}
          <div className="flex items-center justify-between border-b border-slate-200 p-3 bg-slate-50/70">
            <div className="flex items-center gap-2">
              <span className="font-heading text-sm font-bold text-slate-900">Ticket en cours</span>
              <span className="rounded-full bg-slate-900 px-2 py-0.5 text-[10px] font-bold text-white">
                {cart.reduce((sum, i) => sum + i.qty, 0)} art.
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                onClick={handleHoldTicket}
                disabled={cart.length === 0}
                className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-40 cursor-pointer shadow-2xs"
              >
                Mettre en attente
              </button>
              <button
                onClick={clearCart}
                disabled={cart.length === 0}
                className="rounded-lg border border-rose-200 bg-rose-50 px-2 py-1 text-[11px] font-bold text-rose-700 hover:bg-rose-100 disabled:opacity-40 cursor-pointer shadow-2xs"
              >
                Vider
              </button>
            </div>
          </div>

          {/* Customer Selector */}
          <div className="border-b border-slate-200 p-2.5 bg-slate-50/40">
            <select
              value={selectedCustomer?.id || ""}
              onChange={(e) => {
                const found = customers.find((c) => c.id === e.target.value);
                setSelectedCustomer(found || null);
              }}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 focus:border-primary focus:outline-none"
            >
              <option value="">👤 Client Comptoir (Par défaut)</option>
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} {c.phone ? `(${c.phone})` : ""} · Dette: {money(c.currentCreditBalanceMillimes)}
                </option>
              ))}
            </select>
            {selectedCustomer && (
              <div className="mt-1 flex items-center justify-between px-1 text-[10px] font-medium text-slate-600">
                <span>Dette actuelle: <strong className="text-amber-700">{money(selectedCustomer.currentCreditBalanceMillimes)}</strong></span>
                <span>Plafond: <strong>{selectedCustomer.creditLimitMillimes > 0 ? money(selectedCustomer.creditLimitMillimes) : "Illimité"}</strong></span>
              </div>
            )}
          </div>

          {/* Cart Item Rows */}
          <div className="flex-1 overflow-y-auto divide-y divide-slate-100 p-2">
            {cart.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center p-6 text-center text-slate-400">
                <span className="text-4xl mb-2">🧾</span>
                <p className="text-sm font-semibold text-slate-600">Ticket vide</p>
                <p className="text-xs">Touchez un article ou scannez son code-barres pour commencer la vente.</p>
              </div>
            ) : (
              cart.map((item) => (
                <div key={item.variantId} className="flex items-center justify-between py-2.5 px-2 hover:bg-slate-50 rounded-xl transition">
                  <div className="flex-1 pr-2">
                    <h4 className="text-xs font-bold text-slate-900 leading-snug">{item.productName}</h4>
                    <div className="text-[11px] text-slate-500 font-medium">
                      {item.variantLabel !== "Standard" && <span>{item.variantLabel} · </span>}
                      <span>{money(item.priceMillimes)}</span>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={() => updateQty(item.variantId, -1)}
                      className="flex size-7 items-center justify-center rounded-lg border border-slate-200 bg-white font-bold text-slate-700 shadow-2xs hover:bg-slate-100 active:scale-95 cursor-pointer"
                    >
                      −
                    </button>
                    <span className="w-6 text-center text-xs font-extrabold text-slate-900 font-mono">
                      {item.qty}
                    </span>
                    <button
                      onClick={() => updateQty(item.variantId, 1)}
                      className="flex size-7 items-center justify-center rounded-lg border border-slate-200 bg-white font-bold text-slate-700 shadow-2xs hover:bg-slate-100 active:scale-95 cursor-pointer"
                    >
                      +
                    </button>
                  </div>

                  <div className="w-20 text-right font-mono text-xs font-bold text-slate-900 pl-2">
                    {money(item.priceMillimes * item.qty)}
                  </div>

                  <button
                    onClick={() => removeFromCart(item.variantId)}
                    className="ml-2 text-slate-300 hover:text-rose-600 transition"
                  >
                    ✕
                  </button>
                </div>
              ))
            )}
          </div>

          {/* Cart Footer & Totals */}
          <div className="border-t border-slate-200 bg-slate-50 p-4 space-y-2">
            <div className="flex justify-between text-xs text-slate-600">
              <span>Sous-total Brut</span>
              <span className="font-mono">{money(subtotalTtc)}</span>
            </div>

            {discountPercent > 0 && (
              <div className="flex justify-between text-xs font-bold text-rose-600">
                <span>Remise ({discountPercent}%)</span>
                <span className="font-mono">−{money(discountMillimes)}</span>
              </div>
            )}

            <div className="flex items-center justify-between border-t border-slate-200 pt-2">
              <span className="font-heading text-sm font-extrabold uppercase text-slate-900">Total TTC</span>
              <span className="font-mono text-2xl font-black text-slate-900">
                {money(finalTotalTtc)}
              </span>
            </div>

            {/* Quick Actions (Discount, Encaissement) */}
            <div className="grid grid-cols-4 gap-2 pt-1">
              <button
                type="button"
                onClick={() => setShowDiscountModal(true)}
                disabled={cart.length === 0}
                className="col-span-1 rounded-xl border border-slate-300 bg-white py-3 text-xs font-bold text-slate-700 hover:bg-slate-100 disabled:opacity-40 cursor-pointer shadow-2xs"
              >
                {discountPercent > 0 ? `−${discountPercent}%` : "Remise"}
              </button>

              <button
                type="button"
                onClick={() => {
                  setPayments([]);
                  setCurrentCashTendered(finalTotalTtc);
                  setShowPaymentModal(true);
                }}
                disabled={cart.length === 0 || !session}
                className="col-span-3 flex items-center justify-center gap-2 rounded-2xl bg-emerald-600 py-3.5 text-sm font-extrabold uppercase tracking-wider text-white shadow-md hover:bg-emerald-700 disabled:opacity-40 active:scale-98 transition cursor-pointer"
              >
                <span>Encaiser {money(finalTotalTtc)}</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* =====================================================================
          Modal 1: Open Cash Session
         ===================================================================== */}
      {isOpeningSession && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs animate-fade-in">
          <div className="w-full max-w-lg rounded-3xl bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b pb-3 mb-4">
              <h2 className="font-heading text-lg font-bold text-slate-900">
                Ouverture de Session de Caisse · {register.name}
              </h2>
            </div>

            <p className="text-xs text-slate-600 mb-4">
              Veuillez compter et déclarer le fond de caisse initial (espèces présentes dans le tiroir-caisse).
            </p>

            <DenominationCounter
              counts={openingDenoms}
              onChange={(counts, total) => {
                setOpeningDenoms(counts);
                setOpeningFloat(total);
              }}
            />

            <div className="mt-6 flex justify-end gap-3 border-t pt-4">
              <button
                type="button"
                onClick={handleOpenSession}
                disabled={sessionBusy}
                className="flex items-center gap-2 rounded-2xl bg-emerald-600 px-6 py-3 text-xs font-bold uppercase tracking-wider text-white shadow-md hover:bg-emerald-700 active:scale-95 disabled:opacity-50 cursor-pointer"
              >
                {sessionBusy ? "Ouverture en cours…" : `Valider et Ouvrir la Caisse (${money(openingFloat)})`}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          Modal 2: Discount Modal
         ===================================================================== */}
      {showDiscountModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs animate-fade-in">
          <div className="w-full max-w-sm rounded-3xl bg-white p-6 shadow-2xl">
            <h3 className="font-heading text-base font-bold text-slate-900 mb-3">Appliquer une Remise</h3>

            <div className="grid grid-cols-4 gap-2 mb-4">
              {[5, 10, 15, 20].map((pct) => (
                <button
                  key={pct}
                  onClick={() => setDiscountPercent(pct)}
                  className={`rounded-xl border py-2 text-xs font-bold transition cursor-pointer ${
                    discountPercent === pct
                      ? "border-primary bg-primary text-white"
                      : "border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
                  }`}
                >
                  {pct}%
                </button>
              ))}
            </div>

            <label className="block text-xs font-semibold text-slate-700 mb-1">Motif de la remise :</label>
            <input
              type="text"
              placeholder="ex: Client fidèle, promotion saisonnière..."
              value={discountReason}
              onChange={(e) => setDiscountReason(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs mb-3"
            />

            {discountPercent > 10 && (
              <div className="rounded-xl border border-amber-300 bg-amber-50 p-2.5 text-xs text-amber-900 mb-3">
                <span className="font-bold">Autorisation responsable requise :</span>
                <p className="text-[11px] mt-0.5">La remise dépasse 10%. Veuillez saisir le code PIN responsable.</p>
                <input
                  type="password"
                  placeholder="PIN Responsable (1234)"
                  value={managerPin}
                  onChange={(e) => setManagerPin(e.target.value)}
                  className="mt-2 w-full rounded-lg border border-amber-300 bg-white px-2 py-1 text-xs"
                />
              </div>
            )}

            <div className="flex justify-between items-center border-t pt-3">
              <button
                onClick={() => {
                  setDiscountPercent(0);
                  setShowDiscountModal(false);
                }}
                className="text-xs text-rose-600 hover:underline"
              >
                Annuler Remise
              </button>
              <button
                onClick={() => setShowDiscountModal(false)}
                className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white hover:bg-slate-800"
              >
                Confirmer
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          Modal 3: Split Payment Modal & Change Calculator
         ===================================================================== */}
      {showPaymentModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs animate-fade-in">
          <div className="w-full max-w-2xl rounded-3xl bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b pb-3 mb-4">
              <div>
                <h3 className="font-heading text-lg font-bold text-slate-900">Encaissement Ticket</h3>
                <p className="text-xs text-slate-500">Paiements uniques ou fractionnés (Espèces, Carte TPE, Chèque, Crédit)</p>
              </div>
              <button onClick={() => setShowPaymentModal(false)} className="text-slate-400 hover:text-slate-600 text-lg">
                ✕
              </button>
            </div>

            {/* Total Due Banner */}
            <div className="grid grid-cols-3 gap-3 rounded-2xl bg-slate-900 p-4 text-white mb-4">
              <div>
                <span className="text-[10px] uppercase tracking-wider text-slate-400">Total à Payer</span>
                <div className="text-xl font-black font-mono">{money(finalTotalTtc)}</div>
              </div>
              <div>
                <span className="text-[10px] uppercase tracking-wider text-slate-400">Déjà Encaissé</span>
                <div className="text-xl font-black font-mono text-emerald-400">{money(totalPaid)}</div>
              </div>
              <div>
                <span className="text-[10px] uppercase tracking-wider text-slate-400">
                  {totalPaid >= finalTotalTtc ? "Rendu Monnaie" : "Reste Dû"}
                </span>
                <div className={`text-xl font-black font-mono ${totalPaid >= finalTotalTtc ? "text-amber-400" : "text-rose-400"}`}>
                  {totalPaid >= finalTotalTtc ? money(changeDue) : money(remainingDue)}
                </div>
              </div>
            </div>

            {/* Payment Method Selector */}
            <div className="grid grid-cols-4 gap-2 mb-4">
              {(["cash", "card", "check", "credit"] as PaymentMethod[]).map((m) => (
                <button
                  key={m}
                  onClick={() => setActivePaymentMethod(m)}
                  className={`flex flex-col items-center justify-center gap-1 rounded-2xl border p-3 font-bold transition cursor-pointer ${
                    activePaymentMethod === m
                      ? "border-emerald-600 bg-emerald-50 text-emerald-900 ring-2 ring-emerald-600"
                      : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  <span className="text-xl">
                    {m === "cash" ? "💵" : m === "card" ? "💳" : m === "check" ? "📑" : "👤"}
                  </span>
                  <span className="text-xs">
                    {m === "cash" ? "Espèces" : m === "card" ? "Carte TPE" : m === "check" ? "Chèque" : "Crédit Ájel"}
                  </span>
                </button>
              ))}
            </div>

            {/* Cash Quick Tender Buttons */}
            {activePaymentMethod === "cash" && (
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3 mb-4 space-y-2">
                <span className="text-xs font-semibold text-slate-700">Montant reçu du client :</span>
                <div className="flex flex-wrap gap-2">
                  {[finalTotalTtc, 10_000, 20_000, 30_000, 50_000, 100_000].map((amt, idx) => (
                    <button
                      key={idx}
                      onClick={() => {
                        setCurrentCashTendered(amt);
                        handleAddPayment("cash", amt);
                      }}
                      className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 font-mono text-xs font-bold text-slate-800 shadow-2xs hover:bg-slate-100 active:scale-95 transition"
                    >
                      {money(amt)} {amt === finalTotalTtc ? "(Exact)" : ""}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Existing Payments in this Ticket */}
            {payments.length > 0 && (
              <div className="border rounded-xl p-3 mb-4 space-y-1 text-xs">
                <div className="font-bold text-slate-700 mb-1">Règlements enregistrés pour ce ticket :</div>
                {payments.map((p, idx) => (
                  <div key={idx} className="flex justify-between items-center py-1 border-b border-slate-100 last:border-none">
                    <span className="capitalize">{p.method === "cash" ? "Espèces" : p.method === "card" ? "Carte TPE" : p.method === "check" ? "Chèque" : "Crédit Client"}</span>
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold">{money(p.amountMillimes)}</span>
                      <button
                        onClick={() => setPayments((prev) => prev.filter((_, i) => i !== idx))}
                        className="text-rose-500 hover:text-rose-700"
                      >
                        ✕
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {paymentError && (
              <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-semibold text-rose-700">
                {paymentError}
              </div>
            )}

            {/* Validation Buttons */}
            <div className="flex items-center justify-between border-t pt-4">
              <button
                onClick={() => setShowPaymentModal(false)}
                className="text-xs text-slate-500 hover:underline"
              >
                Retour au ticket
              </button>
              <button
                onClick={handleValidateSale}
                disabled={paymentBusy || totalPaid < finalTotalTtc}
                className="flex items-center gap-2 rounded-2xl bg-emerald-600 px-6 py-3.5 text-xs font-extrabold uppercase tracking-wider text-white shadow-md hover:bg-emerald-700 disabled:opacity-40 active:scale-95 transition cursor-pointer"
              >
                {paymentBusy ? "Validation…" : "Confirmer et Émettre Ticket"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          Modal 4: Sale Completed & 80mm Receipt Print
         ===================================================================== */}
      {completedSale && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs animate-fade-in overflow-y-auto">
          <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl my-8">
            <div className="flex flex-col items-center text-center pb-4 border-b">
              <span className="flex size-12 items-center justify-center rounded-full bg-emerald-100 text-emerald-600 text-2xl mb-2">
                ✓
              </span>
              <h3 className="font-heading text-lg font-bold text-slate-900">Vente Réussie !</h3>
              <p className="text-xs text-slate-500">Ticket n° {completedSale.receiptNumber}</p>
            </div>

            <div className="my-4">
              <Receipt80mm
                storeName={storeName}
                receiptNumber={completedSale.receiptNumber}
                orderNumber={completedSale.orderNumber}
                date={completedSale.date}
                customerName={selectedCustomer?.name}
                customerPhone={selectedCustomer?.phone}
                items={completedSale.items}
                subtotalHtMillimes={completedSale.subtotalHtMillimes}
                taxMillimes={completedSale.taxMillimes}
                discountMillimes={completedSale.discountMillimes}
                totalTtcMillimes={completedSale.totalTtcMillimes}
                payments={completedSale.payments}
                changeDueMillimes={completedSale.changeDueMillimes}
              />
            </div>

            <div className="flex justify-center border-t pt-4">
              <button
                onClick={() => setCompletedSale(null)}
                className="w-full rounded-2xl bg-slate-900 py-3 text-xs font-bold uppercase tracking-wider text-white shadow-md hover:bg-slate-800 cursor-pointer"
              >
                Nouvelle Vente
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          Modal 5: Held Tickets List
         ===================================================================== */}
      {showHeldModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs animate-fade-in">
          <div className="w-full max-w-lg rounded-3xl bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b pb-3 mb-4">
              <h3 className="font-heading text-base font-bold text-slate-900">Tickets en Attente</h3>
              <button onClick={() => setShowHeldModal(false)} className="text-slate-400 hover:text-slate-600">✕</button>
            </div>

            {heldTickets.length === 0 ? (
              <p className="text-center py-6 text-xs text-slate-400">Aucun ticket en attente.</p>
            ) : (
              <div className="divide-y divide-slate-100 max-h-80 overflow-y-auto">
                {heldTickets.map((t) => (
                  <div key={t.id} className="flex items-center justify-between py-3">
                    <div>
                      <div className="font-bold text-xs text-slate-900">{t.ticketName}</div>
                      <div className="text-[11px] text-slate-500">
                        Créé le {new Date(t.createdAt).toLocaleTimeString("fr-FR")}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => handleResumeHeldTicket(t)}
                        className="rounded-xl bg-slate-900 px-3 py-1.5 text-xs font-bold text-white hover:bg-slate-800"
                      >
                        Reprendre
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function splitPosLabel(label: string): { color: string; size: string } {
  const idx = label.indexOf("/");
  if (idx !== -1) {
    return {
      color: label.slice(0, idx).trim(),
      size: label.slice(idx + 1).trim(),
    };
  }
  return { color: "", size: label };
}

function PosGroupedGrid({
  items,
  onAdd,
  money,
}: {
  items: PosProductItem[];
  onAdd: (item: PosProductItem) => void;
  money: (m: number) => string;
}) {
  const groups = useMemo(() => {
    const map = new Map<string, { productId: string; productName: string; variants: PosProductItem[] }>();
    for (const item of items) {
      const existing = map.get(item.productId);
      if (existing) {
        existing.variants.push(item);
      } else {
        map.set(item.productId, {
          productId: item.productId,
          productName: item.productName,
          variants: [item],
        });
      }
    }
    return Array.from(map.values());
  }, [items]);

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5">
      {groups.map((g) => (
        <PosProductGroupCard key={g.productId} group={g} onAdd={onAdd} money={money} />
      ))}
    </div>
  );
}

function PosProductGroupCard({
  group,
  onAdd,
  money,
}: {
  group: { productId: string; productName: string; variants: PosProductItem[] };
  onAdd: (item: PosProductItem) => void;
  money: (m: number) => string;
}) {
  const parsed = useMemo(() => {
    return group.variants.map((v) => {
      const { color, size } = splitPosLabel(v.variantLabel);
      const colorHex = (v.options as Record<string, string> | undefined)?.color || "#334155";
      return { v, color, size, colorHex };
    });
  }, [group.variants]);

  const colors = useMemo(() => {
    const map = new Map<string, { name: string; hex: string; imageUrl: string | null }>();
    for (const p of parsed) {
      if (p.color && !map.has(p.color)) {
        map.set(p.color, { name: p.color, hex: p.colorHex, imageUrl: p.v.imageUrl });
      }
    }
    return Array.from(map.values());
  }, [parsed]);

  const [selectedColor, setSelectedColor] = useState<string>(colors[0]?.name || "");

  const activeColor = colors.some((c) => c.name === selectedColor)
    ? selectedColor
    : colors[0]?.name || "";

  const activeVariants = activeColor
    ? parsed.filter((p) => p.color === activeColor)
    : parsed;

  const displayImage =
    activeVariants.find((p) => p.v.imageUrl)?.v.imageUrl ||
    group.variants.find((v) => v.imageUrl)?.imageUrl ||
    null;

  const totalStock = group.variants.reduce((s, v) => s + v.stock, 0);
  const minPrice = Math.min(...activeVariants.map((p) => p.v.priceMillimes));

  // Single-variant product: clicking whole card adds directly
  if (group.variants.length === 1) {
    const only = group.variants[0];
    return (
      <button
        type="button"
        onClick={() => onAdd(only)}
        className="group flex flex-col justify-between overflow-hidden rounded-2xl border border-slate-200/90 bg-white p-3 text-start shadow-2xs transition-all hover:border-slate-900 hover:shadow-md active:scale-97 cursor-pointer"
      >
        <div>
          {displayImage ? (
            <div className="mb-2.5 h-32 w-full overflow-hidden rounded-xl bg-slate-100">
              <img
                src={displayImage}
                alt={group.productName}
                className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
              />
            </div>
          ) : (
            <div className="mb-2.5 flex h-28 w-full items-center justify-center rounded-xl bg-slate-100 text-xl font-bold text-slate-400">
              📦
            </div>
          )}
          <h3 className="font-heading text-xs font-extrabold text-slate-950 line-clamp-1">
            {group.productName}
          </h3>
          <p className="text-[11px] text-slate-500 mt-0.5">{only.variantLabel}</p>
        </div>

        <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2">
          <span className="font-mono text-xs font-extrabold text-slate-950">{money(only.priceMillimes)}</span>
          <span
            className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold ${
              only.stock > 5
                ? "bg-emerald-50 text-emerald-700"
                : only.stock > 0
                  ? "bg-amber-50 text-amber-700"
                  : "bg-rose-50 text-rose-700"
            }`}
          >
            {only.stock} en stock
          </span>
        </div>
      </button>
    );
  }

  return (
    <div className="flex flex-col justify-between overflow-hidden rounded-2xl border border-slate-200/90 bg-white p-3 shadow-2xs transition hover:shadow-md">
      <div>
        {displayImage ? (
          <div className="relative mb-2.5 h-32 w-full overflow-hidden rounded-xl bg-slate-100">
            <img
              src={displayImage}
              alt={group.productName}
              className="h-full w-full object-cover transition-all duration-200"
            />
            <span
              className={`absolute top-2 end-2 rounded-full px-2 py-0.5 text-[10px] font-bold shadow-xs backdrop-blur-sm ${
                totalStock > 5
                  ? "bg-white/90 text-emerald-700"
                  : totalStock > 0
                    ? "bg-amber-50/95 text-amber-800"
                    : "bg-rose-50/95 text-rose-700"
              }`}
            >
              {totalStock} stock
            </span>
          </div>
        ) : (
          <div className="mb-2.5 flex h-28 w-full items-center justify-center rounded-xl bg-slate-100 text-xl font-bold text-slate-400">
            📦
          </div>
        )}

        <div className="flex items-start justify-between gap-2">
          <h3 className="font-heading text-xs font-extrabold text-slate-950 line-clamp-1">
            {group.productName}
          </h3>
          <span className="font-mono text-xs font-extrabold text-slate-950 shrink-0">
            {money(minPrice)}
          </span>
        </div>

        {/* Color Swatches */}
        {colors.length > 0 && (
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            {colors.map((c) => {
              const isSelected = c.name === activeColor;
              return (
                <button
                  key={c.name}
                  type="button"
                  onClick={() => setSelectedColor(c.name)}
                  title={c.name}
                  className={`flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold transition cursor-pointer ${
                    isSelected
                      ? "border-slate-950 bg-slate-950 text-white shadow-2xs"
                      : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                  }`}
                >
                  <span
                    className="size-2.5 rounded-full border border-black/15 shrink-0"
                    style={{ backgroundColor: c.hex }}
                  />
                  <span>{c.name}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* 1-Tap Size Pills */}
      <div className="mt-2.5 border-t border-slate-100 pt-2">
        <div className="flex flex-wrap gap-1.5">
          {activeVariants.map(({ v, size }) => {
            const disabled = v.stock <= 0;
            return (
              <button
                key={v.variantId}
                type="button"
                disabled={disabled}
                onClick={() => onAdd(v)}
                title={`${v.variantLabel} · ${money(v.priceMillimes)} (${v.stock} en stock)`}
                className={`rounded-lg border px-2 py-1 text-[11px] font-bold transition active:scale-95 ${
                  disabled
                    ? "border-slate-100 bg-slate-50 text-slate-300 line-through cursor-not-allowed"
                    : "border-slate-200 bg-white text-slate-800 hover:border-slate-950 hover:bg-slate-950 hover:text-white cursor-pointer shadow-2xs"
                }`}
              >
                <span>{size || v.variantLabel}</span>
                <span className="ms-1 text-[9px] opacity-60">({v.stock})</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

