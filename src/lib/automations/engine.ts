import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { enqueueNotification } from "@/lib/notifications/outbox";

export interface AutomationRunSummary {
  ruleKey: string;
  itemsMatched: number;
  actionsEnqueued: number;
  summary: string;
  status: "success" | "error";
}

export async function runTenantAutomations(
  tenantId: string,
  triggerSource: "cron" | "manual" = "cron",
  onlyRuleKey?: string
): Promise<AutomationRunSummary[]> {
  const admin = createAdminClient();
  const today = new Date().toISOString().slice(0, 10);

  let rulesQuery = admin
    .from("automation_rules")
    .select("*")
    .eq("tenant_id", tenantId);

  if (onlyRuleKey) {
    rulesQuery = rulesQuery.eq("rule_key", onlyRuleKey);
  } else {
    rulesQuery = rulesQuery.eq("is_enabled", true);
  }

  const [{ data: rules }, { data: settings }, { data: tenantRow }] = await Promise.all([
    rulesQuery,
    admin.from("tenant_notification_settings").select("*").eq("tenant_id", tenantId).maybeSingle(),
    admin.from("tenants").select("name, email, phone, default_locale").eq("id", tenantId).single(),
  ]);

  const ownerEmail = settings?.owner_email || tenantRow?.email || "";
  const ownerPhone = settings?.owner_phone || tenantRow?.phone || "";
  const results: AutomationRunSummary[] = [];

  for (const rule of rules ?? []) {
    const cfg = (rule.config as Record<string, any>) || {};
    let itemsMatched = 0;
    let actionsEnqueued = 0;
    let summary = "";
    let status: "success" | "error" = "success";

    try {
      // 1. LOW STOCK ALERT
      if (rule.rule_key === "low_stock_alert") {
        const threshold = Number(cfg.threshold ?? settings?.low_stock_threshold ?? 5);
        const { data: variants } = await admin
          .from("product_variants")
          .select("id, sku, stock, options, products!inner(name, slug, status)")
          .eq("tenant_id", tenantId)
          .eq("track_stock", true)
          .eq("products.status", "active")
          .lte("stock", threshold)
          .limit(30);

        const lowList = variants ?? [];
        itemsMatched = lowList.length;

        for (const v of lowList) {
          const prod = v.products as any;
          const prodName =
            prod?.name?.[tenantRow?.default_locale || "fr"] || prod?.name?.fr || prod?.slug || "Produit";
          const optLabel = (v.options as any)?.label || "";
          const fullName = optLabel ? `${prodName} (${optLabel})` : prodName;

          if (ownerEmail && (settings?.email_enabled ?? true)) {
            const res = await enqueueNotification({
              tenantId,
              event: "low_stock",
              channel: "email",
              recipient: ownerEmail,
              idempotencyKey: `auto:low_stock:email:${v.id}:${today}`,
              payload: {
                variantId: v.id,
                productName: fullName,
                sku: v.sku,
                currentStock: v.stock,
                threshold,
              },
            });
            if (res.queued) actionsEnqueued++;
          }

          if (ownerPhone && (settings?.whatsapp_enabled ?? true)) {
            const res = await enqueueNotification({
              tenantId,
              event: "low_stock",
              channel: "whatsapp",
              recipient: ownerPhone,
              idempotencyKey: `auto:low_stock:wa:${v.id}:${today}`,
              payload: {
                variantId: v.id,
                productName: fullName,
                sku: v.sku,
                currentStock: v.stock,
                threshold,
              },
            });
            if (res.queued) actionsEnqueued++;
          }
        }

        summary = `${itemsMatched} variante(s) ≤ ${threshold} détectée(s), ${actionsEnqueued} alerte(s) en file.`;
      }

      // 2. POST-DELIVERY REVIEW REQUEST
      else if (rule.rule_key === "post_delivery_review") {
        const delayDays = Number(cfg.delay_days ?? 3);
        const cutoff = new Date(Date.now() - delayDays * 24 * 60 * 60 * 1000).toISOString();

        const { data: orders } = await admin
          .from("orders")
          .select("id, order_number, total_millimes, shipping_address, customer_id, updated_at")
          .eq("tenant_id", tenantId)
          .eq("status", "delivered")
          .lte("updated_at", cutoff)
          .order("updated_at", { ascending: false })
          .limit(30);

        const eligible = orders ?? [];
        itemsMatched = eligible.length;

        for (const o of eligible) {
          const addr = (o.shipping_address as Record<string, any>) || {};
          const custEmail = addr.email;
          const custPhone = addr.phone;
          const custName = addr.name || "Client";

          if (custEmail && (settings?.email_enabled ?? true)) {
            const res = await enqueueNotification({
              tenantId,
              event: "order_delivered",
              channel: "email",
              recipient: custEmail,
              idempotencyKey: `auto:review_followup:email:${o.id}`,
              payload: {
                orderId: o.id,
                orderNumber: o.order_number,
                totalMillimes: o.total_millimes,
                customerName: custName,
                customerPhone: custPhone || "",
                locale: (tenantRow?.default_locale as "fr" | "ar" | "en") || "fr",
                itemsCount: 1,
                itemsSummary: "Donnez votre avis sur votre commande livrée",
              },
            });
            if (res.queued) actionsEnqueued++;
          }
        }

        summary = `${itemsMatched} commande(s) livrée(s) > ${delayDays}j, ${actionsEnqueued} relance(s) avis en file.`;
      }

      // 3. STALE PENDING ORDER ALERT
      else if (rule.rule_key === "stale_pending_order_alert") {
        const staleHours = Number(cfg.stale_hours ?? 24);
        const cutoff = new Date(Date.now() - staleHours * 60 * 60 * 1000).toISOString();

        const { data: pendingOrders } = await admin
          .from("orders")
          .select("id, order_number, total_millimes, shipping_address, created_at")
          .eq("tenant_id", tenantId)
          .eq("status", "pending")
          .lte("created_at", cutoff)
          .limit(25);

        const stale = pendingOrders ?? [];
        itemsMatched = stale.length;

        for (const o of stale) {
          const addr = (o.shipping_address as Record<string, any>) || {};
          if (ownerEmail && (settings?.email_enabled ?? true)) {
            const res = await enqueueNotification({
              tenantId,
              event: "order_created",
              channel: "email",
              recipient: ownerEmail,
              idempotencyKey: `auto:stale_pending:${o.id}:${today}`,
              payload: {
                orderId: o.id,
                orderNumber: o.order_number,
                totalMillimes: o.total_millimes,
                customerName: addr.name || "Client",
                customerPhone: addr.phone || "",
                locale: "fr",
                itemsCount: 1,
                itemsSummary: `⚠️ En attente depuis > ${staleHours}h`,
              },
            });
            if (res.queued) actionsEnqueued++;
          }
        }

        summary = `${itemsMatched} commande(s) en attente > ${staleHours}h, ${actionsEnqueued} rappel(s) en file.`;
      }

      // 4. DAILY OWNER DIGEST
      else if (rule.rule_key === "daily_owner_digest") {
        const startOfDay = new Date();
        startOfDay.setHours(0, 0, 0, 0);

        const { data: todayOrders } = await admin
          .from("orders")
          .select("id, total_millimes, status")
          .eq("tenant_id", tenantId)
          .gte("created_at", startOfDay.toISOString());

        const list = todayOrders ?? [];
        itemsMatched = list.length;
        const validRevenue = list
          .filter((o) => !["cancelled", "returned"].includes(o.status))
          .reduce((s, o) => s + Number(o.total_millimes || 0), 0);

        if (ownerEmail && (settings?.email_enabled ?? true)) {
          const res = await enqueueNotification({
            tenantId,
            event: "order_created",
            channel: "email",
            recipient: ownerEmail,
            idempotencyKey: `auto:daily_digest:${tenantId}:${today}`,
            payload: {
              orderId: tenantId,
              orderNumber: 0,
              totalMillimes: validRevenue,
              customerName: tenantRow?.name || "Boutique",
              customerPhone: ownerPhone,
              locale: "fr",
              itemsCount: list.length,
              itemsSummary: `Bilan du ${today} : ${list.length} commande(s), ${(validRevenue / 1000).toFixed(3)} TND`,
            },
          });
          if (res.queued) actionsEnqueued++;
        }

        summary = `Bilan du jour : ${list.length} cmd, ${(validRevenue / 1000).toFixed(3)} TND (${actionsEnqueued} envoi(s) en file).`;
      }
    } catch (err: any) {
      status = "error";
      summary = err?.message || "Erreur d'exécution du workflow";
    }

    // Update rule execution metadata & insert run log
    await Promise.all([
      admin
        .from("automation_rules")
        .update({
          last_run_at: new Date().toISOString(),
          last_status: status,
          runs_count: (rule.runs_count || 0) + 1,
          updated_at: new Date().toISOString(),
        })
        .eq("id", rule.id),
      admin.from("automation_runs").insert({
        tenant_id: tenantId,
        rule_key: rule.rule_key,
        trigger_source: triggerSource,
        items_matched: itemsMatched,
        actions_enqueued: actionsEnqueued,
        summary,
        status,
      }),
    ]);

    results.push({
      ruleKey: rule.rule_key,
      itemsMatched,
      actionsEnqueued,
      summary,
      status,
    });
  }

  return results;
}

