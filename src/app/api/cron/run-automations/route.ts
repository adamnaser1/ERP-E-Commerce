import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { runTenantAutomations } from "@/lib/automations/engine";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const authHeader = req.headers.get("authorization");
  const url = new URL(req.url);
  const secret = url.searchParams.get("secret");
  const expectedSecret = process.env.CRON_SECRET;

  const providedSecret = authHeader?.replace(/^Bearer\s+/i, "") || secret;
  if (!expectedSecret || providedSecret !== expectedSecret) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const admin = createAdminClient();
  const { data: tenants, error } = await admin
    .from("tenants")
    .select("id")
    .eq("is_active", true);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const summary: Record<string, any> = {};
  for (const t of tenants ?? []) {
    summary[t.id] = await runTenantAutomations(t.id, "cron");
  }

  return NextResponse.json({ ok: true, tenantsProcessed: (tenants ?? []).length, summary });
}

