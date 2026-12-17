import { matchNamedColor } from "@/lib/colorExtractor";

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

export interface StoreContext {
  tenantName: string;
  defaultLocale: string;
  products: any[];
  orders: any[];
  promos: any[];
  zones: any[];
  pageviews: any[];
}

export interface FlatVariant {
  productId: string;
  productName: string;
  productSlug: string;
  productStatus: string;
  variantId: string;
  label: string;
  colorHex: string | null;
  colorName: string;
  sku: string;
  stock: number;
  priceMillimes: number;
}

const STOP_WORDS = new Set([
  "le", "la", "les", "un", "une", "des", "de", "du", "d", "au", "aux", "en", "et", "ou",
  "pour", "par", "sur", "avec", "sans", "dans", "a", "à", "est", "sont", "ce", "cet", "cette",
  "mon", "ma", "mes", "ton", "ta", "vos", "nos", "ajoute", "ajouter", "rajoute", "augmente",
  "augmenter", "retire", "retirer", "enleve", "diminue", "mets", "mettre", "fixe", "fixer",
  "change", "changer", "passe", "passer", "modifie", "modifier", "stock", "quantite", "quantité",
  "taille", "couleur", "coloris", "produit", "article", "variante", "declinaison", "déclinaison",
  "prix", "tarif", "description", "commande", "cmd", "statut", "svp", "stp", "please", "the",
]);

export function normalizeText(str: string): string {
  return (str || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/['’"/\\_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function tokenizeQuery(str: string): string[] {
  return normalizeText(str)
    .split(" ")
    .filter((t) => t.length > 0 && !STOP_WORDS.has(t) && !/^\d+$/.test(t));
}

export function flattenVariants(products: any[], defaultLocale: string): FlatVariant[] {
  const result: FlatVariant[] = [];
  for (const p of products) {
    const pName =
      (p.name as any)?.[defaultLocale] ||
      (p.name as any)?.fr ||
      (p.name as any)?.en ||
      (p.name as any)?.ar ||
      p.slug;
    for (const v of (p.product_variants as any[]) || []) {
      const colorHex = v.options?.color || null;
      const colorName = colorHex ? matchNamedColor(colorHex).name : "";
      result.push({
        productId: p.id,
        productName: pName,
        productSlug: p.slug || "",
        productStatus: p.status || "active",
        variantId: v.id,
        label: v.options?.label || v.sku || "Standard",
        colorHex,
        colorName,
        sku: v.sku || "",
        stock: Number(v.stock ?? 0),
        priceMillimes: Number(v.price_millimes ?? 0),
      });
    }
  }
  return result;
}

export function findBestVariantMatch(
  query: string,
  variants: FlatVariant[]
): { best: FlatVariant | null; runnerUp: FlatVariant | null; score: number } {
  const tokens = tokenizeQuery(query);
  // Also keep numeric size tokens like 36..46
  const sizeNumTokens = (normalizeText(query).match(/\b(3[5-9]|4[0-6])\b/g) || []);
  const allTokens = [...new Set([...tokens, ...sizeNumTokens])];

  if (allTokens.length === 0) return { best: null, runnerUp: null, score: 0 };

  const scored = variants.map((v) => {
    const pTokens = new Set(normalizeText(`${v.productName} ${v.productSlug}`).split(" "));
    const lTokens = new Set(normalizeText(`${v.label} ${v.sku} ${v.colorName}`).split(" "));
    const fullProd = normalizeText(v.productName);
    const fullLabel = normalizeText(v.label);

    let score = 0;
    let productMatched = false;
    let variantMatched = false;

    for (const tok of allTokens) {
      if (pTokens.has(tok) || (tok.length >= 3 && fullProd.includes(tok))) {
        score += 10;
        productMatched = true;
      }
      if (lTokens.has(tok) || (tok.length >= 2 && fullLabel.includes(tok))) {
        score += 7;
        variantMatched = true;
      }
    }

    if (productMatched && variantMatched) score += 8;
    return { v, score };
  });

  scored.sort((a, b) => b.score - a.score);
  const top = scored[0];
  if (!top || top.score === 0) return { best: null, runnerUp: null, score: 0 };
  const second = scored[1]?.score === top.score ? scored[1].v : null;
  return { best: top.v, runnerUp: second, score: top.score };
}

export function findBestProductMatch(query: string, products: any[], defaultLocale: string): any | null {
  const tokens = tokenizeQuery(query);
  if (tokens.length === 0) return null;

  let best: any = null;
  let bestScore = 0;

  for (const p of products) {
    const names = [
      (p.name as any)?.[defaultLocale] || "",
      (p.name as any)?.fr || "",
      (p.name as any)?.en || "",
      (p.name as any)?.ar || "",
      p.slug || "",
    ]
      .map(normalizeText)
      .join(" ");

    const pTokens = new Set(names.split(" "));
    let score = 0;
    for (const tok of tokens) {
      if (pTokens.has(tok)) score += 10;
      else if (tok.length >= 3 && names.includes(tok)) score += 5;
    }
    if (score > bestScore) {
      bestScore = score;
      best = p;
    }
  }
  return bestScore > 0 ? best : null;
}

export function findBestOrderMatch(query: string, orders: any[]): any | null {
  // Match #62, commande 62, cmd 62, order 62
  const numMatch = query.match(/(?:#|commande|cmd|order|n°|numero|numéro)\s*#?\s*(\d+)/i);
  if (numMatch) {
    const num = parseInt(numMatch[1], 10);
    const found = orders.find((o) => Number(o.order_number) === num);
    if (found) return found;
  }

  // Fallback: match by customer name in shipping_address
  const qNorm = normalizeText(query);
  for (const o of orders) {
    const cName = normalizeText(o.shipping_address?.name || o.customer_name || "");
    if (cName.length >= 3 && qNorm.includes(cName)) return o;
  }
  return null;
}

export function routeAdminAiQuery(message: string, ctx: StoreContext): {
  reply: string;
  actionProposal?: ActionProposal;
} {
  const lower = message.toLowerCase().trim();
  const norm = normalizeText(message);
  const variants = flattenVariants(ctx.products, ctx.defaultLocale);
  const lowStockVariants = variants.filter((v) => v.stock <= 5);

  const confirmedOrders = ctx.orders.filter((o) =>
    ["confirmed", "shipped", "delivered"].includes(o.status)
  );
  const confirmedRevenue =
    confirmedOrders.reduce((sum, o) => sum + Number(o.total_millimes || 0), 0) / 1000;
  const uniqueVisitors = new Set(ctx.pageviews.map((pv) => pv.visitor_id)).size;

  // =========================================================================
  // 1. ORDER OPERATIONS (Query, Confirm, Ship, Deliver, Cancel, Mark Paid)
  // =========================================================================
  const hasOrderWord =
    norm.includes("commande") ||
    norm.includes("cmd") ||
    norm.includes("order") ||
    /#\d+/.test(message) ||
    norm.includes("طلب") ||
    norm.includes("الطلبات");

  if (hasOrderWord) {
    const targetOrder = findBestOrderMatch(message, ctx.orders);

    // 1A. Cancel / Return an order
    if (
      norm.includes("annul") ||
      norm.includes("supprim") ||
      norm.includes("retour") ||
      norm.includes("cancel") ||
      norm.includes("الغاء") ||
      norm.includes("إلغاء")
    ) {
      if (!targetOrder) {
        const recentList = ctx.orders
          .slice(0, 5)
          .map((o) => `• **#${o.order_number}** — ${o.shipping_address?.name || "Client"} (${(o.total_millimes / 1000).toFixed(3)} TND · \`${o.status}\`)`)
          .join("\n");
        return {
          reply: `Précisez le numéro de la commande à annuler (ex: *"Annule la commande #${ctx.orders[0]?.order_number ?? 1}"*).\n\n📋 **Commandes récentes :**\n${recentList}`,
        };
      }

      if (["cancelled", "returned", "delivered"].includes(targetOrder.status)) {
        return {
          reply: `⚠️ La commande **#${targetOrder.order_number}** est déjà au statut **\`${targetOrder.status}\`** et ne peut pas être annulée.`,
        };
      }

      const kind = norm.includes("retour") ? "returned" : "cancelled";
      const reasonMatch = message.match(/(?:raison|car|pour|motif)\s*:?\s*(.+)$/i);
      const reason = reasonMatch?.[1]?.trim() || "Annulation demandée par l'administrateur";

      return {
        reply: `J'ai préparé l'annulation de la commande **#${targetOrder.order_number}** (${targetOrder.shipping_address?.name || "Client"} · ${(targetOrder.total_millimes / 1000).toFixed(3)} TND).\n\n🛡️ *Confirmez ci-dessous pour annuler et réintégrer automatiquement le stock :*`,
        actionProposal: {
          type: "cancel_order",
          title: `${kind === "cancelled" ? "Annuler" : "Retourner"} la commande #${targetOrder.order_number}`,
          summary: `Passer la commande #${targetOrder.order_number} en "${kind}" et réintégrer les articles en stock.`,
          details: {
            "Commande": `#${targetOrder.order_number}`,
            "Client": targetOrder.shipping_address?.name || "—",
            "Montant": `${(targetOrder.total_millimes / 1000).toFixed(3)} TND`,
            "Statut actuel": targetOrder.status,
            "Motif": reason,
          },
          payload: {
            orderId: targetOrder.id,
            kind,
            reason,
          },
        },
      };
    }

    // 1B. Mark order as paid
    if (norm.includes("paye") || norm.includes("encaisse") || norm.includes("paid") || norm.includes("مدفوع")) {
      if (!targetOrder) {
        return {
          reply: `Précisez le numéro de commande à marquer payée (ex: *"Marque la commande #${ctx.orders[0]?.order_number ?? 1} comme payée"*).`,
        };
      }
      return {
        reply: `J'ai préparé l'enregistrement du paiement pour la commande **#${targetOrder.order_number}**.\n\n🛡️ *Confirmez l'encaissement ci-dessous :*`,
        actionProposal: {
          type: "mark_order_paid",
          title: `Marquer la commande #${targetOrder.order_number} comme payée`,
          summary: `Enregistrer le paiement complet (${(targetOrder.total_millimes / 1000).toFixed(3)} TND) pour la commande #${targetOrder.order_number}.`,
          details: {
            "Commande": `#${targetOrder.order_number}`,
            "Client": targetOrder.shipping_address?.name || "—",
            "Montant": `${(targetOrder.total_millimes / 1000).toFixed(3)} TND`,
            "Paiement actuel": targetOrder.payment_status || "unpaid",
          },
          payload: {
            orderId: targetOrder.id,
            reason: "Paiement confirmé via Assistant IA",
          },
        },
      };
    }

    // 1C. Advance order status (confirm / ship / deliver)
    const wantsConfirm = norm.includes("confirm") || norm.includes("valid") || norm.includes("accept") || norm.includes("تاكيد") || norm.includes("تأكيد");
    const wantsShip = norm.includes("expedi") || norm.includes("envoi") || norm.includes("ship") || norm.includes("شحن");
    const wantsDeliver = norm.includes("livr") || norm.includes("deliv") || norm.includes("توصيل");

    if (wantsConfirm || wantsShip || wantsDeliver) {
      if (!targetOrder) {
        const pendingOrders = ctx.orders.filter((o) => o.status === "pending").slice(0, 5);
        const list = (pendingOrders.length ? pendingOrders : ctx.orders.slice(0, 5))
          .map((o) => `• **#${o.order_number}** — ${o.shipping_address?.name || "Client"} (${(o.total_millimes / 1000).toFixed(3)} TND · \`${o.status}\`)`)
          .join("\n");
        return {
          reply: `Je n'ai pas trouvé le numéro de commande dans votre demande. Précisez par exemple *"Confirme la commande #${pendingOrders[0]?.order_number ?? ctx.orders[0]?.order_number ?? 1}"*.\n\n📦 **Commandes disponibles :**\n${list}`,
        };
      }

      const to: "confirmed" | "shipped" | "delivered" = wantsDeliver
        ? "delivered"
        : wantsShip
          ? "shipped"
          : "confirmed";

      const actionLabel = to === "confirmed" ? "Confirmer" : to === "shipped" ? "Expédier" : "Marquer livrée";

      return {
        reply: `J'ai préparé la mise à jour de la commande **#${targetOrder.order_number}** (${targetOrder.shipping_address?.name || "Client"}).\n\n🛡️ *Confirmez ci-dessous pour appliquer le nouveau statut et notifier le client :*`,
        actionProposal: {
          type: "advance_order",
          title: `${actionLabel} la commande #${targetOrder.order_number}`,
          summary: `Passer la commande #${targetOrder.order_number} de "${targetOrder.status}" à "${to}".`,
          details: {
            "Commande": `#${targetOrder.order_number}`,
            "Client": targetOrder.shipping_address?.name || "—",
            "Gouvernorat": targetOrder.shipping_address?.governorate || "—",
            "Total": `${(targetOrder.total_millimes / 1000).toFixed(3)} TND`,
            "Transition": `${targetOrder.status} → ${to}`,
          },
          payload: {
            orderId: targetOrder.id,
            to,
          },
        },
      };
    }

    // 1D. Inspect specific order or list orders by status
    if (targetOrder) {
      return {
        reply: `📦 **Détails de la commande #${targetOrder.order_number} :**
• **Client :** ${targetOrder.shipping_address?.name || "—"} (${targetOrder.shipping_address?.phone || "—"})
• **Destination :** ${targetOrder.shipping_address?.governorate || "—"}
• **Montant total :** **${(targetOrder.total_millimes / 1000).toFixed(3)} TND**
• **Statut :** \`${targetOrder.status}\` · **Paiement :** \`${targetOrder.payment_status || "—"}\`
• **Date :** ${new Date(targetOrder.created_at).toLocaleString("fr-FR")}

💡 *Vous pouvez me demander : "Confirme la commande #${targetOrder.order_number}", "Expédie #${targetOrder.order_number}" ou "Annule #${targetOrder.order_number}".*`,
      };
    }

    // Filter orders by requested status
    let filtered = ctx.orders;
    let statusTitle = "Commandes récentes";
    if (norm.includes("attente") || norm.includes("pending") || norm.includes("nouvell")) {
      filtered = ctx.orders.filter((o) => o.status === "pending");
      statusTitle = "Commandes en attente";
    } else if (norm.includes("confirm")) {
      filtered = ctx.orders.filter((o) => o.status === "confirmed");
      statusTitle = "Commandes confirmées";
    } else if (norm.includes("expedi")) {
      filtered = ctx.orders.filter((o) => o.status === "shipped");
      statusTitle = "Commandes expédiées";
    } else if (norm.includes("livr")) {
      filtered = ctx.orders.filter((o) => o.status === "delivered");
      statusTitle = "Commandes livrées";
    } else if (norm.includes("annul")) {
      filtered = ctx.orders.filter((o) => o.status === "cancelled");
      statusTitle = "Commandes annulées";
    }

    if (filtered.length === 0) {
      return { reply: `Aucune commande trouvée pour **${statusTitle}**.` };
    }

    const listStr = filtered
      .slice(0, 8)
      .map(
        (o) =>
          `• **#${o.order_number}** — ${o.shipping_address?.name || "Client"} (${o.shipping_address?.governorate || "TN"}) : **${(o.total_millimes / 1000).toFixed(3)} TND** · \`${o.status}\``
      )
      .join("\n");

    return {
      reply: `📋 **${statusTitle} (${filtered.length}) :**\n\n${listStr}\n\n💡 *Dites par exemple : "Confirme la commande #${filtered[0].order_number}" ou "Annule la commande #${filtered[0].order_number}".*`,
    };
  }

  // =========================================================================
  // 2. STOCK ADJUSTMENT (Relative OR Absolute, with Fuzzy Variant Matching!)
  // =========================================================================
  const isStockAdjustment =
    (norm.includes("stock") || norm.includes("quantite") || norm.includes("مخزون") || norm.includes("كمية")) &&
    (norm.includes("ajoute") ||
      norm.includes("rajoute") ||
      norm.includes("augmente") ||
      norm.includes("retire") ||
      norm.includes("enleve") ||
      norm.includes("diminue") ||
      norm.includes("mets") ||
      norm.includes("fixe") ||
      norm.includes("passe") ||
      norm.includes("+") ||
      norm.includes("زد") ||
      norm.includes("reapprovisionne"));

  if (isStockAdjustment) {
    const isNegative =
      norm.includes("retire") || norm.includes("enleve") || norm.includes("diminue") || /\-\d+/.test(message);
    const isAbsolute =
      (norm.includes("mets") || norm.includes("fixe") || norm.includes("passe")) &&
      /(?:a|à|=)\s*\d+/.test(norm);

    const absMatch = message.match(/(?:a|à|=)\s*(\d+)/i);
    const numMatch = message.match(/([+-]?\d+)/);
    const rawNum = absMatch ? parseInt(absMatch[1], 10) : numMatch ? Math.abs(parseInt(numMatch[1], 10)) : 10;

    // Strip the quantity phrase before matching the variant so numbers don't confuse size matching
    const cleanedQuery = message
      .replace(/(?:ajoute|rajoute|augmente|retire|enleve|diminue|mets|fixe|passe)\s*(?:le\s+stock\s*(?:de)?)?\s*[+-]?\d+/gi, " ")
      .replace(/(?:a|à|=)\s*\d+/gi, " ");

    const { best, runnerUp } = findBestVariantMatch(cleanedQuery, variants);

    if (!best) {
      const sample = variants
        .slice(0, 6)
        .map((v) => `• **${v.productName}** [${v.label}] (Stock : ${v.stock})`)
        .join("\n");
      return {
        reply: `Je n'ai pas trouvé de produit/variante correspondant précisément à votre demande.\n\n📦 **Exemples de variantes disponibles :**\n${sample}\n\n💡 *Précisez le nom du produit et la variante (ex: "Ajoute 10 au stock de Jeans Noir / M").*`,
      };
    }

    const qtyDelta = isAbsolute ? rawNum - best.stock : isNegative ? -rawNum : rawNum;

    if (qtyDelta === 0) {
      return {
        reply: `Le stock de **${best.productName} (${best.label})** est déjà à **${best.stock} unités**. Aucun changement nécessaire.`,
      };
    }

    const newStock = best.stock + qtyDelta;
    if (newStock < 0) {
      return {
        reply: `⚠️ Impossible de retirer ${Math.abs(qtyDelta)} unités : **${best.productName} (${best.label})** n'a que **${best.stock} unité(s)** en stock.`,
      };
    }

    const sign = qtyDelta > 0 ? `+${qtyDelta}` : `${qtyDelta}`;
    const ambiguityNote = runnerUp
      ? `\n\n*(Note : "${runnerUp.productName} (${runnerUp.label})" correspondait aussi partiellement — vérifiez bien ci-dessous avant de confirmer.)*`
      : "";

    return {
      reply: `J'ai identifié l'article demandé : **${best.productName} (${best.label})** (stock actuel : **${best.stock}**).${ambiguityNote}\n\n🛡️ *Veuillez confirmer l'ajustement (${sign} unité(s)) ci-dessous :*`,
      actionProposal: {
        type: "adjust_stock",
        title: `Ajuster le stock : ${sign} unité(s)`,
        summary: `Enregistrer un mouvement de stock de ${sign} pièce(s) pour "${best.productName} (${best.label})".`,
        details: {
          "Article": best.productName,
          "Déclinaison": best.label,
          "SKU": best.sku || "—",
          "Stock actuel": `${best.stock} unité(s)`,
          "Mouvement": sign,
          "Nouveau stock": `${newStock} unité(s)`,
        },
        payload: {
          variantId: best.variantId,
          qtyDelta,
          reason: `Ajustement via Assistant IA (${sign})`,
        },
      },
    };
  }

  // =========================================================================
  // 3. PROMOTIONS (Create, Enable/Disable, List)
  // =========================================================================
  if (norm.includes("promo") || norm.includes("remise") || norm.includes("code") || norm.includes("خصم")) {
    // 3A. Toggle promo (disable/enable)
    if (norm.includes("desactiv") || norm.includes("activ") || norm.includes("stop") || norm.includes("coup")) {
      const targetPromo = ctx.promos.find((p) => lower.includes(p.code.toLowerCase()));
      if (targetPromo) {
        const enable = !norm.includes("desactiv") && !norm.includes("stop") && !norm.includes("coup");
        return {
          reply: `J'ai préparé la ${enable ? "réactivation" : "désactivation"} du code promo **${targetPromo.code}**.\n\n🛡️ *Confirmez ci-dessous :*`,
          actionProposal: {
            type: "toggle_promotion",
            title: `${enable ? "Activer" : "Désactiver"} le code promo "${targetPromo.code}"`,
            summary: `Passer le code ${targetPromo.code} à ${enable ? "Actif" : "Inactif"}.`,
            details: {
              "Code": targetPromo.code,
              "Statut actuel": targetPromo.is_active ? "Actif" : "Inactif",
              "Nouveau statut": enable ? "Actif" : "Inactif",
            },
            payload: { promoId: targetPromo.id, isActive: enable },
          },
        };
      }
    }

    // 3B. Create promo
    if (
      norm.includes("cree") ||
      norm.includes("creer") ||
      norm.includes("ajoute") ||
      norm.includes("nouveau") ||
      norm.includes("انشئ") ||
      norm.includes("اعمل")
    ) {
      let code = "PROMO15";
      let type: "percent" | "fixed" = "percent";
      let val = 15;

      const words = message.toUpperCase().match(/\b[A-Z0-9_-]{3,15}\b/g) || [];
      const foundCode = words.find(
        (w) => !["CODE", "PROMO", "CREE", "CREER", "POUR", "AVEC", "REMISE", "DE", "TND", "DT"].includes(w)
      );
      if (foundCode) code = foundCode;

      const numMatch = message.match(/(\d+)\s*(%|pourcent|dt|tnd)/i) || message.match(/(\d+)/);
      if (numMatch) {
        val = parseInt(numMatch[1], 10);
        if (numMatch[2] && (numMatch[2].toLowerCase().includes("dt") || numMatch[2].toLowerCase().includes("tnd"))) {
          type = "fixed";
          val = val * 1000;
        }
      }

      const displayVal = type === "percent" ? `${val}%` : `${(val / 1000).toFixed(2)} TND`;
      return {
        reply: `J'ai préparé la création du code promotionnel **${code}** avec une réduction de **${displayVal}**.\n\n🛡️ *Confirmez ci-dessous pour l'activer :*`,
        actionProposal: {
          type: "create_promotion",
          title: `Création du code promo "${code}"`,
          summary: `Créer et activer le code ${code} (${displayVal}).`,
          details: {
            "Code promo": code,
            "Type": type === "percent" ? "Pourcentage (%)" : "Montant fixe (TND)",
            "Valeur": displayVal,
            "Statut": "Actif",
          },
          payload: { code, type, value: val, usage_limit: 100 },
        },
      };
    }

    // 3C. List promos
    const promoList = ctx.promos.length
      ? ctx.promos
          .map(
            (p) =>
              `• **${p.code}** : -${p.type === "percent" ? `${p.value}%` : `${(p.value / 1000).toFixed(2)} TND`} (${p.is_active ? "🟢 Actif" : "⚪ Inactif"} · ${p.used_count} utilisation(s))`
          )
          .join("\n")
      : "Aucun code promo configuré pour le moment.";

    return {
      reply: `🎟️ **Codes promotionnels de la boutique :**\n\n${promoList}\n\n💡 *Vous pouvez me demander : "Crée un code promo VIP20 de -20%" ou "Désactive le code ${ctx.promos[0]?.code ?? "PROMO15"}".*`,
    };
  }

  // =========================================================================
  // 4. SHIPPING RULES (Free threshold OR Regional Zone Fee)
  // =========================================================================
  if (norm.includes("livraison") || norm.includes("frais") || norm.includes("شحن")) {
    if (norm.includes("gratuit") || norm.includes("offert") || norm.includes("seuil") || norm.includes("مجاني")) {
      const numMatch = message.match(/(\d+)\s*(?:dt|tnd|dinars?|د)?/i);
      const targetDt = numMatch ? parseInt(numMatch[1], 10) : 120;
      const targetMillimes = targetDt * 1000;
      const currentThresh = ctx.zones[0]?.free_shipping_over_millimes
        ? (ctx.zones[0].free_shipping_over_millimes / 1000).toFixed(0)
        : "100";

      return {
        reply: `J'ai configuré le nouveau seuil de livraison gratuite à **${targetDt} TND**.\n\n🛡️ *Confirmez ci-dessous pour appliquer ce seuil à toutes les zones :*`,
        actionProposal: {
          type: "update_shipping_threshold",
          title: `Livraison gratuite dès ${targetDt} TND`,
          summary: `Définir le seuil de livraison offerte à ${targetDt} TND pour toutes les zones de Tunisie.`,
          details: {
            "Nouveau seuil": `${targetDt} TND`,
            "Seuil actuel": `${currentThresh} TND`,
            "Portée": `${ctx.zones.length} zone(s) régionale(s)`,
          },
          payload: { thresholdMillimes: targetMillimes },
        },
      };
    }

    // Specific zone fee update
    const matchedZone = ctx.zones.find((z) => {
      const zName = normalizeText(z.name || "");
      return zName.split(" ").some((w) => w.length >= 3 && norm.includes(w));
    });
    const feeMatch = message.match(/(\d+(?:[.,]\d+)?)\s*(?:dt|tnd)/i);

    if (matchedZone && feeMatch) {
      const feeMillimes = Math.round(parseFloat(feeMatch[1].replace(",", ".")) * 1000);
      return {
        reply: `J'ai préparé la modification du tarif de livraison pour **${matchedZone.name}**.\n\n🛡️ *Confirmez ci-dessous :*`,
        actionProposal: {
          type: "update_shipping_fee",
          title: `Tarif livraison "${matchedZone.name}" → ${(feeMillimes / 1000).toFixed(3)} TND`,
          summary: `Mettre à jour les frais de livraison pour la zone ${matchedZone.name}.`,
          details: {
            "Zone": matchedZone.name,
            "Tarif actuel": `${(matchedZone.fee_millimes / 1000).toFixed(3)} TND`,
            "Nouveau tarif": `${(feeMillimes / 1000).toFixed(3)} TND`,
          },
          payload: { zoneId: matchedZone.id, feeMillimes },
        },
      };
    }

    const zonesList = ctx.zones
      .map(
        (z) =>
          `• **${z.name}** : **${(z.fee_millimes / 1000).toFixed(3)} TND** (gratuit dès ${(z.free_shipping_over_millimes / 1000).toFixed(0)} TND)`
      )
      .join("\n");
    return {
      reply: `🚚 **Zones de livraison configurées :**\n\n${zonesList}\n\n💡 *Exemple : "Mets la livraison gratuite à partir de 120 DT" ou "Passe les frais de Grand Tunis à 6 DT".*`,
    };
  }

  // =========================================================================
  // 5. PRODUCT PRICE, STATUS & DESCRIPTION UPDATES
  // =========================================================================
  if (norm.includes("prix") || norm.includes("tarif")) {
    const prod = findBestProductMatch(message, ctx.products, ctx.defaultLocale);
    const priceMatch = message.match(/(\d+(?:[.,]\d+)?)\s*(?:dt|tnd)?/i);
    if (prod && priceMatch) {
      const priceMillimes = Math.round(parseFloat(priceMatch[1].replace(",", ".")) * 1000);
      const pName = (prod.name as any)?.[ctx.defaultLocale] || prod.slug;
      const curPrice = prod.product_variants?.[0]?.price_millimes ?? 0;
      return {
        reply: `J'ai préparé la modification du prix de **${pName}**.\n\n🛡️ *Confirmez ci-dessous :*`,
        actionProposal: {
          type: "update_product_price",
          title: `Changer le prix de "${pName}" → ${(priceMillimes / 1000).toFixed(3)} TND`,
          summary: `Appliquer le prix de ${(priceMillimes / 1000).toFixed(3)} TND à toutes les variantes de "${pName}".`,
          details: {
            "Produit": pName,
            "Prix actuel": `${(curPrice / 1000).toFixed(3)} TND`,
            "Nouveau prix": `${(priceMillimes / 1000).toFixed(3)} TND`,
          },
          payload: { productId: prod.id, priceMillimes },
        },
      };
    }
  }

  if (
    (norm.includes("produit") || norm.includes("article")) &&
    (norm.includes("brouillon") || norm.includes("archiv") || norm.includes("activ") || norm.includes("desactiv"))
  ) {
    const prod = findBestProductMatch(message, ctx.products, ctx.defaultLocale);
    if (prod) {
      const pName = (prod.name as any)?.[ctx.defaultLocale] || prod.slug;
      const nextStatus: "active" | "draft" | "archived" = norm.includes("archiv")
        ? "archived"
        : norm.includes("brouillon") || norm.includes("desactiv")
          ? "draft"
          : "active";
      return {
        reply: `J'ai préparé le changement de statut pour **${pName}**.\n\n🛡️ *Confirmez ci-dessous :*`,
        actionProposal: {
          type: "update_product_status",
          title: `Passer "${pName}" en statut "${nextStatus}"`,
          summary: `Modifier la visibilité du produit "${pName}" (${prod.status} → ${nextStatus}).`,
          details: {
            "Produit": pName,
            "Statut actuel": prod.status,
            "Nouveau statut": nextStatus,
          },
          payload: { productId: prod.id, status: nextStatus },
        },
      };
    }
  }

  if (norm.includes("description") || norm.includes("redig") || norm.includes("وصف")) {
    const sampleProd = findBestProductMatch(message, ctx.products, ctx.defaultLocale) || ctx.products[0];
    const pTitle = sampleProd
      ? (sampleProd.name as any)?.[ctx.defaultLocale] || sampleProd.slug
      : "Article de Mode Élégant";
    const generatedDescFr = `L'alliance parfaite entre élégance intemporelle et confort d'exception. Conçu avec des matières premium soigneusement sélectionnées, ce modèle sublime votre allure en toutes circonstances. Finitions soignées, tombé impeccable et durabilité remarquable.`;

    return {
      reply: `✨ **Proposition de description optimisée pour "${pTitle}" :**\n\n> "${generatedDescFr}"`,
      actionProposal: sampleProd
        ? {
            type: "update_product_description",
            title: `Appliquer la description à "${pTitle}"`,
            summary: `Enregistrer cette description sur la fiche produit "${pTitle}".`,
            details: {
              "Produit": pTitle,
              "Langue": "Français (FR)",
              "Longueur": `${generatedDescFr.length} caractères`,
            },
            payload: { productId: sampleProd.id, locale: "fr", description: generatedDescFr },
          }
        : undefined,
    };
  }

  // =========================================================================
  // 6. INVENTORY & LOW STOCK QUERIES
  // =========================================================================
  if (norm.includes("rupture") || norm.includes("faible") || norm.includes("stock") || norm.includes("مخزون")) {
    // Check if asking about a specific product's stock
    const specificMatch = findBestProductMatch(message, ctx.products, ctx.defaultLocale);
    if (specificMatch) {
      const pName = (specificMatch.name as any)?.[ctx.defaultLocale] || specificMatch.slug;
      const vList = (specificMatch.product_variants || [])
        .map((v: any) => `• **${v.options?.label || v.sku || "Standard"}** : **${v.stock} unité(s)** (${(v.price_millimes / 1000).toFixed(3)} TND)`)
        .join("\n");
      return {
        reply: `📦 **État du stock pour "${pName}" :**\n\n${vList}\n\n💡 *Pour modifier le stock, dites par exemple : "Ajoute 10 au stock de ${pName} ${specificMatch.product_variants?.[0]?.options?.label || ""}".*`,
      };
    }

    if (lowStockVariants.length === 0) {
      return {
        reply: `🎉 **Vos stocks sont au vert !** Aucune variante n'est en rupture ou en dessous de 5 unités.`,
      };
    }

    const listStr = lowStockVariants
      .slice(0, 8)
      .map((v) => `• ⚠️ **${v.productName}** [${v.label}] : **${v.stock} restant(s)**`)
      .join("\n");

    return {
      reply: `⚠️ **Alerte Réapprovisionnement (${lowStockVariants.length} variante(s) ≤ 5) :**\n\n${listStr}\n\n💡 *Dites exactement la variante à réapprovisionner, par exemple : "Ajoute 10 au stock de ${lowStockVariants[0].productName} ${lowStockVariants[0].label}".*`,
    };
  }

  // =========================================================================
  // 7. ANALYTICS & KPI SUMMARY
  // =========================================================================
  if (
    norm.includes("vente") ||
    norm.includes("chiffre") ||
    norm.includes("stat") ||
    norm.includes("bilan") ||
    norm.includes("rapport") ||
    norm.includes("visiteur") ||
    norm.includes("مبيعات")
  ) {
    const aov = confirmedOrders.length > 0 ? (confirmedRevenue / confirmedOrders.length).toFixed(3) : "0.000";
    const convRate = uniqueVisitors > 0 ? ((ctx.orders.length / uniqueVisitors) * 100).toFixed(1) : "—";
    const pendingCount = ctx.orders.filter((o) => o.status === "pending").length;

    return {
      reply: `📊 **Bilan Opérationnel (${ctx.tenantName}) :**

• 💰 **Chiffre d'affaires validé :** **${confirmedRevenue.toFixed(3)} TND**
• 🛍️ **Commandes :** **${ctx.orders.length}** (${pendingCount} en attente, ${confirmedOrders.length} confirmées/livrées)
• 🎯 **Panier moyen (AOV) :** **${aov} TND**
• 👥 **Visiteurs uniques récents :** **${uniqueVisitors}** (Conversion : **${convRate}%**)
• 📦 **Catalogue :** **${ctx.products.length} produits** (${lowStockVariants.length} alertes stock)`,
    };
  }

  // =========================================================================
  // 8. DEFAULT HELP
  // =========================================================================
  return {
    reply: `Je suis votre **Co-pilote IA Exécutif** pour **${ctx.tenantName}**. Voici tout ce que je peux exécuter pour vous (avec votre confirmation) :

• 📦 **Commandes :** *"Commandes en attente"*, *"Confirme la commande #62"*, *"Expédie #62"*, *"Annule #62"*, *"Marque #62 comme payée"*
• 📊 **Stocks ciblés :** *"Ajoute 10 au stock de Jeans Noir taille M"*, *"Mets le stock de chemise Blanc / M à 20"*
• 🏷️ **Produits :** *"Passe le prix de Jeans à 75 DT"*, *"Passe chemise en brouillon"*, *"Rédige une description pour Jeans"*
• 🎟️ **Promotions :** *"Crée un code promo VIP20 de -20%"*, *"Désactive le code SOLDE15"*
• 🚚 **Livraison :** *"Livraison gratuite dès 120 DT"*, *"Passe Grand Tunis à 6 DT"*`,
  };
}
