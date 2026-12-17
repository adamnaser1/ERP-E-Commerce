import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { renderNotificationTemplate } from "@/lib/notifications/templates";
import { sendNotification } from "@/lib/notifications/sender";
import type { NotificationEvent } from "@/lib/notifications/types";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  // 1. Authenticate with CRON_SECRET
  const authHeader = req.headers.get("authorization");
  const url = new URL(req.url);
  const secret = url.searchParams.get("secret");
  const expectedSecret = process.env.CRON_SECRET;

  const providedSecret = authHeader?.replace(/^Bearer\s+/i, "") || secret;
  if (!expectedSecret || providedSecret !== expectedSecret) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const admin = createAdminClient();

  // 2. Claim batch of notifications atomically using FOR UPDATE SKIP LOCKED
  const { data: batch, error: claimErr } = await admin.rpc("claim_notifications_batch", {
    p_limit: 25,
  });

  if (claimErr) {
    console.error("Failed to claim notifications batch:", claimErr.message);
    return NextResponse.json({ error: "Failed to claim batch", details: claimErr.message }, { status: 500 });
  }

  const items = (batch as any[]) || [];
  if (items.length === 0) {
    return NextResponse.json({ processed: 0, sent: 0, failed: 0 });
  }

  let sentCount = 0;
  let failedCount = 0;

  for (const item of items) {
    try {
      // Fetch tenant name for subject branding
      const { data: tenant } = await admin
        .from("tenants")
        .select("name")
        .eq("id", item.tenant_id)
        .maybeSingle();

      const shopName = tenant?.name || "Boutique";

      // Render content
      const rendered = renderNotificationTemplate(
        item.event as NotificationEvent,
        item.payload,
        shopName
      );

      // Dispatch
      const result = await sendNotification({
        channel: item.channel,
        recipient: item.recipient,
        subject: rendered.subject,
        html: rendered.html,
        text: rendered.text,
        senderName: shopName,
      });

      if (result.ok) {
        // Success
        await admin
          .from("notification_outbox")
          .update({
            status: "sent",
            sent_at: new Date().toISOString(),
            error: null,
          })
          .eq("id", item.id);
        sentCount++;
      } else {
        // Provider returned failure
        const nextAttempts = (item.attempts || 0) + 1;
        const maxAttempts = item.max_attempts || 5;
        const backoffSeconds = Math.min(Math.pow(2, nextAttempts) * 30, 3600); // 30s, 60s, 120s, 240s...
        const nextAttemptAt = new Date(Date.now() + backoffSeconds * 1000).toISOString();

        await admin
          .from("notification_outbox")
          .update({
            status: nextAttempts >= maxAttempts ? "failed" : "pending",
            attempts: nextAttempts,
            next_attempt_at: nextAttemptAt,
            error: result.error || "Delivery failed",
          })
          .eq("id", item.id);
        failedCount++;
      }
    } catch (err: any) {
      console.error(`Error processing notification ${item.id}:`, err);
      const nextAttempts = (item.attempts || 0) + 1;
      const maxAttempts = item.max_attempts || 5;

      await admin
        .from("notification_outbox")
        .update({
          status: nextAttempts >= maxAttempts ? "failed" : "pending",
          attempts: nextAttempts,
          next_attempt_at: new Date(Date.now() + 60000).toISOString(),
          error: err.message || "Unknown processing error",
        })
        .eq("id", item.id);
      failedCount++;
    }
  }

  return NextResponse.json({
    processed: items.length,
    sent: sentCount,
    failed: failedCount,
  });
}

