import "server-only";
import { createClient } from "@supabase/supabase-js";

// SERVICE client: BYPASSES RLS. Use only for: checkout, payment webhooks, audit log writes,
// chatbot tool execution. RULE: every query made with it MUST filter by tenant_id explicitly,
// and the tenant_id must come from the server (resolved host), never from the request body.
export function createAdminClient() {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
