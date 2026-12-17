"use server";
import { z } from "zod";
import { redirect } from "@/i18n/navigation";
import { requireAdmin } from "@/lib/admin/session";
import { logAudit } from "@/lib/audit";
import { createAdminClient } from "@/lib/supabase/admin";

const addSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
  role: z.enum(["admin", "staff", "cashier", "accountant"]),
  password: z.string().min(12).max(100),
});
export type AddMemberResult =
  | { ok: true; existing: boolean }
  | { ok: false; error: "validation" | "already_member" | "failed" };

/** Owner creates a team account (temporary password, shown once by the form) or adds an existing account. */
export async function addMemberAction(input: unknown): Promise<AddMemberResult> {
  const { tenant, userId } = await requireAdmin(["owner"]);
  const parsed = addSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "validation" };
  const d = parsed.data;

  const admin = createAdminClient();
  let uid: string | null = null;
  let existing = false;
  const { data, error } = await admin.auth.admin.createUser({ email: d.email, password: d.password, email_confirm: true });
  if (error || !data.user) {
    const { data: found } = await admin.rpc("user_id_by_email", { p_email: d.email });
    if (!found) { console.error("createUser failed", error?.message); return { ok: false, error: "failed" }; }
    uid = found as string;
    existing = true; // we never touch the password of an account that already exists
  } else uid = data.user.id;

  // tenant_id comes from the verified session, never from the browser.
  const { error: mErr } = await admin.from("tenant_members").insert({ tenant_id: tenant.id, user_id: uid, role: d.role });
  if (mErr) return { ok: false, error: mErr.code === "23505" ? "already_member" : "failed" };

  await logAudit({ tenantId: tenant.id, actorId: userId, action: "team.add", entity: "member", entityId: uid, diff: { email: d.email, role: d.role } });
  return { ok: true, existing };
}

const back = (error?: string) => `/admin/team${error ? `?error=${error}` : ""}`;

async function guardTarget(formData: FormData) {
  const ctx = await requireAdmin(["owner"]);
  const target = z.string().uuid().parse(formData.get("userId"));
  if (target === ctx.userId) return { ...ctx, target, error: "cannot_self" as const };
  const { data: m } = await ctx.supabase.from("tenant_members").select("role").eq("tenant_id", ctx.tenant.id).eq("user_id", target).maybeSingle();
  if (!m) return { ...ctx, target, error: "failed" as const };
  if (m.role === "owner") return { ...ctx, target, error: "cannot_owner" as const };
  return { ...ctx, target, error: null };
}

export async function changeRoleAction(formData: FormData) {
  const g = await guardTarget(formData);
  if (g.error) return redirect({ href: back(g.error), locale: g.locale });
  const role = z.enum(["admin", "staff", "cashier", "accountant"]).parse(formData.get("role"));
  const { error } = await g.supabase.from("tenant_members").update({ role }).eq("tenant_id", g.tenant.id).eq("user_id", g.target);
  if (!error) await logAudit({ tenantId: g.tenant.id, actorId: g.userId, action: "team.role", entity: "member", entityId: g.target, diff: { role } });
  return redirect({ href: back(error ? "failed" : undefined), locale: g.locale });
}

export async function removeMemberAction(formData: FormData) {
  const g = await guardTarget(formData);
  if (g.error) return redirect({ href: back(g.error), locale: g.locale });
  const { error } = await g.supabase.from("tenant_members").delete().eq("tenant_id", g.tenant.id).eq("user_id", g.target);
  if (!error) await logAudit({ tenantId: g.tenant.id, actorId: g.userId, action: "team.remove", entity: "member", entityId: g.target });
  return redirect({ href: back(error ? "failed" : undefined), locale: g.locale });
}
