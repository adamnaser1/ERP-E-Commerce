"use server";
import { requireAdmin } from "@/lib/admin/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { logAudit } from "@/lib/audit";
import { z } from "zod";

export interface ExecuteAiActionResult {
  ok: boolean;
  message: string;
  details?: Record<string, any>;
}

const createPromoSchema = z.object({
  code: z.string().trim().min(3).max(30).regex(/^[A-Za-z0-9_-]+$/, "Code promo invalide"),
  type: z.enum(["percent", "fixed"]),
  value: z.number().int().positive("La valeur doit être positive"),
  usage_limit: z.number().int().positive().nullable().optional(),
});

const togglePromoSchema = z.object({
  promoId: z.string().uuid("ID de promotion invalide"),
  isActive: z.boolean(),
});

const adjustStockSchema = z.object({
  variantId: z.string().uuid("ID de variante invalide"),
  qtyDelta: z.number().int().refine((n) => n !== 0, "Le delta ne peut être 0"),
  reason: z.string().max(250).optional(),
});

const advanceOrderSchema = z.object({
  orderId: z.string().uuid("ID de commande invalide"),
  to: z.enum(["confirmed", "shipped", "delivered"]),
});

const cancelOrderSchema = z.object({
  orderId: z.string().uuid("ID de commande invalide"),
  kind: z.enum(["cancelled", "returned"]).default("cancelled"),
  reason: z.string().trim().min(3, "Une raison d'annulation (min 3 caractères) est requise").max(500),
});

const markOrderPaidSchema = z.object({
  orderId: z.string().uuid("ID de commande invalide"),
  reason: z.string().trim().min(3).max(300).default("Paiement confirmé via Assistant IA"),
});

const updateShippingThresholdSchema = z.object({
  thresholdMillimes: z.number().int().min(0, "Le montant doit être positif ou nul"),
});

const updateShippingFeeSchema = z.object({
  zoneId: z.string().uuid("ID de zone invalide"),
  feeMillimes: z.number().int().min(0, "Le montant doit être positif ou nul"),
});

const updateProductDescSchema = z.object({
  productId: z.string().uuid("ID de produit invalide"),
  locale: z.enum(["fr", "ar", "en"]),
  description: z.string().min(5).max(5000),
});

const updateProductPriceSchema = z.object({
  productId: z.string().uuid("ID de produit invalide"),
  variantId: z.string().uuid().optional(),
  priceMillimes: z.number().int().positive("Le prix doit être positif"),
});

const updateProductStatusSchema = z.object({
  productId: z.string().uuid("ID de produit invalide"),
  status: z.enum(["active", "draft", "archived"]),
});

export async function executeAiAction(
  actionType: string,
  payload: Record<string, any>
): Promise<ExecuteAiActionResult> {
  // Strict admin authorization: re-check session, MFA, tenant membership and role on every call.
  const staffAllowed = actionType === "advance_order";
  const { supabase, tenant, userId } = await requireAdmin(
    staffAllowed ? ["owner", "admin", "staff"] : ["owner", "admin"]
  );
  const admin = createAdminClient();

  try {
    switch (actionType) {
      case "create_promotion": {
        const parsed = createPromoSchema.parse(payload);
        const code = parsed.code.toUpperCase();

        if (parsed.type === "percent" && parsed.value > 100) {
          return { ok: false, message: "Le pourcentage de remise ne peut pas dépasser 100%." };
        }

        const { data: existing } = await admin
          .from("promotions")
          .select("id")
          .eq("tenant_id", tenant.id)
          .eq("code", code)
          .maybeSingle();

        if (existing) {
          const { error: updErr } = await admin
            .from("promotions")
            .update({
              type: parsed.type,
              value: parsed.value,
              usage_limit: parsed.usage_limit ?? null,
              is_active: true,
            })
            .eq("id", existing.id)
            .eq("tenant_id", tenant.id);

          if (updErr) throw updErr;

          await logAudit({
            tenantId: tenant.id,
            actorId: userId,
            actorType: "ai",
            action: "promotion.update",
            entity: "promotion",
            entityId: existing.id,
            diff: { code, type: parsed.type, value: parsed.value },
          });

          return {
            ok: true,
            message: `Le code promo "${code}" existait déjà et a été mis à jour avec succès !`,
            details: { code, type: parsed.type, value: parsed.value },
          };
        }

        const { data: newPromo, error: insErr } = await admin
          .from("promotions")
          .insert({
            tenant_id: tenant.id,
            code,
            type: parsed.type,
            value: parsed.value,
            usage_limit: parsed.usage_limit ?? null,
            used_count: 0,
            is_active: true,
          })
          .select("id")
          .single();

        if (insErr) throw insErr;

        await logAudit({
          tenantId: tenant.id,
          actorId: userId,
          actorType: "ai",
          action: "promotion.create",
          entity: "promotion",
          entityId: newPromo.id,
          diff: { code, type: parsed.type, value: parsed.value },
        });

        return {
          ok: true,
          message: `Code promo "${code}" créé et activé avec succès !`,
          details: { id: newPromo.id, code, type: parsed.type, value: parsed.value },
        };
      }

      case "toggle_promotion": {
        const parsed = togglePromoSchema.parse(payload);
        const { data: promo, error: updErr } = await admin
          .from("promotions")
          .update({ is_active: parsed.isActive })
          .eq("id", parsed.promoId)
          .eq("tenant_id", tenant.id)
          .select("code, is_active")
          .single();

        if (updErr || !promo) {
          return { ok: false, message: "Code promo introuvable." };
        }

        await logAudit({
          tenantId: tenant.id,
          actorId: userId,
          actorType: "ai",
          action: parsed.isActive ? "promotion.enable" : "promotion.disable",
          entity: "promotion",
          entityId: parsed.promoId,
          diff: { code: promo.code, is_active: promo.is_active },
        });

        return {
          ok: true,
          message: `Code promo "${promo.code}" ${promo.is_active ? "activé" : "désactivé"} avec succès.`,
        };
      }

      case "adjust_stock": {
        const parsed = adjustStockSchema.parse(payload);

        const { data: loc, error: locErr } = await admin
          .from("locations")
          .select("id")
          .eq("tenant_id", tenant.id)
          .eq("is_online_default", true)
          .maybeSingle();

        if (locErr || !loc) {
          return { ok: false, message: "Aucun emplacement de stock par défaut trouvé." };
        }

        const { data: movementId, error: rpcErr } = await supabase.rpc("record_stock_movement", {
          p_tenant_id: tenant.id,
          p_variant_id: parsed.variantId,
          p_location_id: loc.id,
          p_qty_delta: parsed.qtyDelta,
          p_kind: "adjustment",
          p_unit_cost_millimes: 0,
          p_reference_type: "manual",
          p_reference_id: null,
          p_reason: parsed.reason || "Ajustement validé via Assistant IA",
          p_actor_id: userId,
        });

        if (rpcErr) throw rpcErr;

        const { data: variant } = await admin
          .from("product_variants")
          .select("sku, stock, options")
          .eq("id", parsed.variantId)
          .eq("tenant_id", tenant.id)
          .single();

        await logAudit({
          tenantId: tenant.id,
          actorId: userId,
          actorType: "ai",
          action: "stock.adjust",
          entity: "product_variant",
          entityId: parsed.variantId,
          diff: { qtyDelta: parsed.qtyDelta, movementId, newStock: variant?.stock },
        });

        const sign = parsed.qtyDelta > 0 ? `+${parsed.qtyDelta}` : `${parsed.qtyDelta}`;
        return {
          ok: true,
          message: `Stock ajusté de ${sign} unités avec succès (Nouveau stock : ${variant?.stock ?? "N/A"}).`,
          details: { variantId: parsed.variantId, newStock: variant?.stock },
        };
      }

      case "advance_order": {
        const parsed = advanceOrderSchema.parse(payload);
        const { error: rpcErr } = await supabase.rpc("advance_order", {
          p_tenant: tenant.id,
          p_order: parsed.orderId,
          p_to: parsed.to,
        });

        if (rpcErr) {
          return {
            ok: false,
            message:
              rpcErr.message === "invalid_transition"
                ? `Transition invalide vers "${parsed.to}" pour l'état actuel de cette commande.`
                : `Impossible de mettre à jour la commande : ${rpcErr.message}`,
          };
        }

        try {
          const { triggerOrderLifecycleNotifications } = await import("@/lib/notifications/outbox");
          const eventMap: Record<string, "order_confirmed" | "order_shipped" | "order_delivered"> = {
            confirmed: "order_confirmed",
            shipped: "order_shipped",
            delivered: "order_delivered",
          };
          if (eventMap[parsed.to]) {
            await triggerOrderLifecycleNotifications({
              tenantId: tenant.id,
              orderId: parsed.orderId,
              event: eventMap[parsed.to],
            });
          }
        } catch (e) {
          console.error("Failed to enqueue status notification:", e);
        }

        await logAudit({
          tenantId: tenant.id,
          actorId: userId,
          actorType: "ai",
          action: `order.${parsed.to}`,
          entity: "order",
          entityId: parsed.orderId,
        });

        const labels: Record<string, string> = {
          confirmed: "confirmée",
          shipped: "expédiée",
          delivered: "livrée",
        };
        return {
          ok: true,
          message: `Commande ${labels[parsed.to]} avec succès (notification client programmée).`,
        };
      }

      case "cancel_order": {
        const parsed = cancelOrderSchema.parse(payload);
        const { error: rpcErr } = await supabase.rpc("cancel_order", {
          p_tenant: tenant.id,
          p_order: parsed.orderId,
          p_reason: parsed.reason,
          p_kind: parsed.kind,
        });

        if (rpcErr) {
          return {
            ok: false,
            message:
              rpcErr.message === "invalid_transition"
                ? "Cette commande ne peut plus être annulée/retournée dans son état actuel."
                : `Échec de l'annulation : ${rpcErr.message}`,
          };
        }

        if (parsed.kind === "cancelled") {
          try {
            const { triggerOrderLifecycleNotifications } = await import("@/lib/notifications/outbox");
            await triggerOrderLifecycleNotifications({
              tenantId: tenant.id,
              orderId: parsed.orderId,
              event: "order_cancelled",
              cancelReason: parsed.reason,
            });
          } catch (e) {
            console.error("Failed to enqueue cancellation notification:", e);
          }
        }

        await logAudit({
          tenantId: tenant.id,
          actorId: userId,
          actorType: "ai",
          action: `order.${parsed.kind}`,
          entity: "order",
          entityId: parsed.orderId,
          diff: { reason: parsed.reason },
        });

        return {
          ok: true,
          message: `Commande ${parsed.kind === "cancelled" ? "annulée" : "marquée retournée"} avec succès (stock réintégré).`,
        };
      }

      case "mark_order_paid": {
        const parsed = markOrderPaidSchema.parse(payload);
        const { markOrderPaidAction } = await import(
          "@/app/[locale]/admin/(panel)/settings/paymentActions"
        );
        const res = await markOrderPaidAction({ orderId: parsed.orderId, reason: parsed.reason });
        if (!res.ok) {
          const errMsg = "error" in res ? res.error : "échec";
          return { ok: false, message: `Impossible de marquer la commande payée : ${errMsg}` };
        }
        return {
          ok: true,
          message: "Commande marquée comme payée avec succès.",
        };
      }

      case "update_shipping_threshold": {
        const parsed = updateShippingThresholdSchema.parse(payload);

        const { error: updErr } = await admin
          .from("shipping_zones")
          .update({
            free_shipping_over_millimes: parsed.thresholdMillimes,
            updated_at: new Date().toISOString(),
          })
          .eq("tenant_id", tenant.id);

        if (updErr) throw updErr;

        await logAudit({
          tenantId: tenant.id,
          actorId: userId,
          actorType: "ai",
          action: "shipping.update_threshold",
          entity: "shipping_zones",
          diff: { thresholdMillimes: parsed.thresholdMillimes },
        });

        const dtVal = (parsed.thresholdMillimes / 1000).toFixed(3);
        return {
          ok: true,
          message: `Seuil de livraison gratuite mis à jour à ${dtVal} TND pour toutes les zones.`,
          details: { thresholdMillimes: parsed.thresholdMillimes },
        };
      }

      case "update_shipping_fee": {
        const parsed = updateShippingFeeSchema.parse(payload);

        const { data: zone, error: updErr } = await admin
          .from("shipping_zones")
          .update({
            fee_millimes: parsed.feeMillimes,
            updated_at: new Date().toISOString(),
          })
          .eq("id", parsed.zoneId)
          .eq("tenant_id", tenant.id)
          .select("name, fee_millimes")
          .single();

        if (updErr) throw updErr;

        await logAudit({
          tenantId: tenant.id,
          actorId: userId,
          actorType: "ai",
          action: "shipping.update_fee",
          entity: "shipping_zone",
          entityId: parsed.zoneId,
          diff: { feeMillimes: parsed.feeMillimes },
        });

        const feeDt = (parsed.feeMillimes / 1000).toFixed(3);
        return {
          ok: true,
          message: `Tarif de livraison pour la zone "${zone?.name}" ajusté à ${feeDt} TND.`,
          details: { zoneId: parsed.zoneId, feeMillimes: parsed.feeMillimes },
        };
      }

      case "update_product_description": {
        const parsed = updateProductDescSchema.parse(payload);

        const { data: prod, error: fetchErr } = await admin
          .from("products")
          .select("name, description")
          .eq("id", parsed.productId)
          .eq("tenant_id", tenant.id)
          .single();

        if (fetchErr || !prod) {
          return { ok: false, message: "Produit introuvable." };
        }

        const currentDesc = (prod.description as Record<string, string>) || {};
        currentDesc[parsed.locale] = parsed.description;

        const { error: updErr } = await admin
          .from("products")
          .update({ description: currentDesc })
          .eq("id", parsed.productId)
          .eq("tenant_id", tenant.id);

        if (updErr) throw updErr;

        await logAudit({
          tenantId: tenant.id,
          actorId: userId,
          actorType: "ai",
          action: "product.update_description",
          entity: "product",
          entityId: parsed.productId,
          diff: { locale: parsed.locale, descriptionLength: parsed.description.length },
        });

        return {
          ok: true,
          message: `Description (${parsed.locale.toUpperCase()}) mise à jour avec succès pour le produit.`,
          details: { productId: parsed.productId, locale: parsed.locale },
        };
      }

      case "update_product_price": {
        const parsed = updateProductPriceSchema.parse(payload);
        let query = admin
          .from("product_variants")
          .update({ price_millimes: parsed.priceMillimes, updated_at: new Date().toISOString() })
          .eq("tenant_id", tenant.id)
          .eq("product_id", parsed.productId);

        if (parsed.variantId) {
          query = query.eq("id", parsed.variantId);
        }

        const { error: updErr } = await query;
        if (updErr) throw updErr;

        await logAudit({
          tenantId: tenant.id,
          actorId: userId,
          actorType: "ai",
          action: "product.update_price",
          entity: "product",
          entityId: parsed.productId,
          diff: { variantId: parsed.variantId ?? "all", priceMillimes: parsed.priceMillimes },
        });

        return {
          ok: true,
          message: `Prix mis à jour à ${(parsed.priceMillimes / 1000).toFixed(3)} TND avec succès.`,
        };
      }

      case "update_product_status": {
        const parsed = updateProductStatusSchema.parse(payload);
        const { error: updErr } = await admin
          .from("products")
          .update({ status: parsed.status })
          .eq("id", parsed.productId)
          .eq("tenant_id", tenant.id);

        if (updErr) throw updErr;

        await logAudit({
          tenantId: tenant.id,
          actorId: userId,
          actorType: "ai",
          action: "product.update_status",
          entity: "product",
          entityId: parsed.productId,
          diff: { status: parsed.status },
        });

        return {
          ok: true,
          message: `Statut du produit passé à "${parsed.status}" avec succès.`,
        };
      }

      default:
        return { ok: false, message: `Type d'action non supporté : ${actionType}` };
    }
  } catch (err: any) {
    console.error("executeAiAction error:", err);
    return {
      ok: false,
      message: err?.message || "Erreur lors de l'exécution sécurisée de l'action.",
    };
  }
}
