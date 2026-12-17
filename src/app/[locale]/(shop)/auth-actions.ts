"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getTenant } from "@/lib/tenant";

const loginSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(6),
});

const registerSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(6),
  fullName: z.string().trim().min(2).max(120),
  phone: z.string().trim().regex(/^(\+216|00216)?[0-9]{8}$/),
});

const resetSchema = z.object({
  email: z.string().trim().email(),
  newPassword: z.string().min(6),
});

const quickLoginSchema = z.object({
  phone: z.string().trim().regex(/^(\+216|00216)?[0-9]{8}$/),
  fullName: z.string().trim().min(2).max(120),
});

/**
 * Links or creates the shop's `customers` row for an authenticated auth user
 * without relying on non-existent ON CONFLICT constraints.
 * Never creates a customer profile for platform admins or store staff.
 */
async function linkCustomerProfile(opts: {
  tenantId: string;
  userId: string;
  email: string;
  fullName: string;
  phone: string;
}) {
  const admin = createAdminClient();

  const [{ data: isPlatformAdmin }, { data: isStaff }] = await Promise.all([
    admin.from("platform_admins").select("user_id").eq("user_id", opts.userId).maybeSingle(),
    admin
      .from("tenant_members")
      .select("role")
      .eq("tenant_id", opts.tenantId)
      .eq("user_id", opts.userId)
      .maybeSingle(),
  ]);

  if (isPlatformAdmin || isStaff) return;

  // 1. Existing row linked to this user_id
  const { data: byUser } = await admin
    .from("customers")
    .select("id")
    .eq("tenant_id", opts.tenantId)
    .eq("user_id", opts.userId)
    .maybeSingle();

  if (byUser) {
    await admin
      .from("customers")
      .update({
        email: opts.email,
        full_name: opts.fullName,
        ...(opts.phone && opts.phone !== "00000000" ? { phone: opts.phone } : {}),
      })
      .eq("id", byUser.id);
    return;
  }

  // 2. Existing guest row matching phone or email in this tenant
  let existingId: string | null = null;
  if (opts.phone && opts.phone !== "00000000") {
    const { data: byPhone } = await admin
      .from("customers")
      .select("id")
      .eq("tenant_id", opts.tenantId)
      .eq("phone", opts.phone)
      .limit(1)
      .maybeSingle();
    if (byPhone) existingId = byPhone.id;
  }
  if (!existingId && opts.email) {
    const { data: byEmail } = await admin
      .from("customers")
      .select("id")
      .eq("tenant_id", opts.tenantId)
      .ilike("email", opts.email)
      .limit(1)
      .maybeSingle();
    if (byEmail) existingId = byEmail.id;
  }

  if (existingId) {
    await admin
      .from("customers")
      .update({
        user_id: opts.userId,
        email: opts.email,
        full_name: opts.fullName,
        ...(opts.phone && opts.phone !== "00000000" ? { phone: opts.phone } : {}),
      })
      .eq("id", existingId);
    return;
  }

  // 3. Insert new customer profile
  const { error: insErr } = await admin.from("customers").insert({
    tenant_id: opts.tenantId,
    user_id: opts.userId,
    email: opts.email,
    full_name: opts.fullName,
    phone: opts.phone || "00000000",
  });
  if (insErr) {
    console.warn("[auth-actions] customer insert failed:", insErr.message);
  }
}

export async function loginCustomer(input: unknown) {
  const parsed = loginSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Format d'e-mail ou mot de passe invalide." };

  const supabase = await createClient();
  let { data, error } = await supabase.auth.signInWithPassword({
    email: parsed.data.email,
    password: parsed.data.password,
  });

  if (error) {
    // If email is not confirmed, confirm it via admin and retry
    if (error.message.toLowerCase().includes("not confirmed") || error.message.toLowerCase().includes("unconfirmed")) {
      const admin = createAdminClient();
      const { data: userList } = await admin.auth.admin.listUsers();
      const users = (userList?.users ?? []) as Array<{ id: string; email?: string }>;
      const matched = users.find((u) => u.email?.toLowerCase() === parsed.data.email.toLowerCase());
      if (matched) {
        await admin.auth.admin.updateUserById(matched.id, { email_confirm: true });
        const retry = await supabase.auth.signInWithPassword({
          email: parsed.data.email,
          password: parsed.data.password,
        });
        data = retry.data;
        error = retry.error;
      }
    }
  }

  if (error || !data.user) {
    return { ok: false, error: "E-mail ou mot de passe incorrect." };
  }

  const tenant = await getTenant();
  if (tenant) {
    await linkCustomerProfile({
      tenantId: tenant.id,
      userId: data.user.id,
      email: data.user.email || parsed.data.email,
      fullName: (data.user.user_metadata?.full_name as string) || parsed.data.email.split("@")[0],
      phone: (data.user.user_metadata?.phone as string) || "00000000",
    });
  }

  revalidatePath("/", "layout");
  return { ok: true };
}

export async function registerCustomer(input: unknown) {
  const parsed = registerSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: "Vérifiez vos informations (téléphone à 8 chiffres, mot de passe de 6 caractères min)." };
  }

  const tenant = await getTenant();
  if (!tenant) return { ok: false, error: "Boutique introuvable." };

  const cleanPhone = parsed.data.phone.replace(/[\s.-]/g, "");
  const admin = createAdminClient();
  const supabase = await createClient();

  const { data: userList } = await admin.auth.admin.listUsers();
  const users = (userList?.users ?? []) as Array<{ id: string; email?: string }>;
  const existingUser = users.find((u) => u.email?.toLowerCase() === parsed.data.email.toLowerCase());

  let userId: string;

  if (existingUser) {
    await admin.auth.admin.updateUserById(existingUser.id, {
      password: parsed.data.password,
      email_confirm: true,
      user_metadata: {
        full_name: parsed.data.fullName,
        phone: cleanPhone,
        tenant_id: tenant.id,
      },
    });
    userId = existingUser.id;
  } else {
    const { data: createData, error: createErr } = await admin.auth.admin.createUser({
      email: parsed.data.email,
      password: parsed.data.password,
      email_confirm: true,
      user_metadata: {
        full_name: parsed.data.fullName,
        phone: cleanPhone,
        tenant_id: tenant.id,
      },
    });

    if (createErr || !createData?.user) {
      return { ok: false, error: createErr?.message || "Impossible de créer le compte." };
    }
    userId = createData.user.id;
  }

  const { error: signInErr } = await supabase.auth.signInWithPassword({
    email: parsed.data.email,
    password: parsed.data.password,
  });

  if (signInErr) {
    return { ok: false, error: "Compte créé mais échec de la connexion automatique." };
  }

  await linkCustomerProfile({
    tenantId: tenant.id,
    userId,
    email: parsed.data.email,
    fullName: parsed.data.fullName,
    phone: cleanPhone,
  });

  revalidatePath("/", "layout");
  return { ok: true };
}

export async function resetCustomerPassword(input: unknown) {
  const parsed = resetSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "E-mail ou mot de passe invalide (6 caractères minimum)." };

  const admin = createAdminClient();
  const supabase = await createClient();

  const { data: userList } = await admin.auth.admin.listUsers();
  const users = (userList?.users ?? []) as Array<{ id: string; email?: string; user_metadata?: Record<string, unknown> }>;
  const existingUser = users.find((u) => u.email?.toLowerCase() === parsed.data.email.toLowerCase());

  if (!existingUser) {
    return { ok: false, error: "Aucun compte associé à cette adresse e-mail. Veuillez créer un compte." };
  }

  await admin.auth.admin.updateUserById(existingUser.id, {
    password: parsed.data.newPassword,
    email_confirm: true,
  });

  const { error } = await supabase.auth.signInWithPassword({
    email: parsed.data.email,
    password: parsed.data.newPassword,
  });

  if (error) {
    return { ok: false, error: "Mot de passe modifié mais la connexion a échoué." };
  }

  const tenant = await getTenant();
  if (tenant) {
    await linkCustomerProfile({
      tenantId: tenant.id,
      userId: existingUser.id,
      email: parsed.data.email,
      fullName: (existingUser.user_metadata?.full_name as string) || parsed.data.email.split("@")[0],
      phone: (existingUser.user_metadata?.phone as string) || "00000000",
    });
  }

  revalidatePath("/", "layout");
  return { ok: true };
}

export async function quickPhoneLogin(input: unknown) {
  const parsed = quickLoginSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Veuillez saisir un numéro de téléphone valide à 8 chiffres." };

  const tenant = await getTenant();
  if (!tenant) return { ok: false, error: "Boutique introuvable." };

  const cleanPhone = parsed.data.phone.replace(/[\s.-]/g, "");
  const syntheticEmail = `client_${cleanPhone}@shop.local`;
  const defaultPassword = `pass_${cleanPhone}_2026`;

  const admin = createAdminClient();
  const supabase = await createClient();

  const { data: userList } = await admin.auth.admin.listUsers();
  const users = (userList?.users ?? []) as Array<{ id: string; email?: string }>;
  let user = users.find((u) => u.email === syntheticEmail);

  if (!user) {
    const { data: newUser } = await admin.auth.admin.createUser({
      email: syntheticEmail,
      password: defaultPassword,
      email_confirm: true,
      user_metadata: {
        full_name: parsed.data.fullName,
        phone: cleanPhone,
        tenant_id: tenant.id,
      },
    });
    user = newUser?.user;
  }

  if (!user) return { ok: false, error: "Impossible de créer la session client." };

  const { error } = await supabase.auth.signInWithPassword({
    email: syntheticEmail,
    password: defaultPassword,
  });

  if (error) return { ok: false, error: "Échec de connexion rapide." };

  await linkCustomerProfile({
    tenantId: tenant.id,
    userId: user.id,
    email: syntheticEmail,
    fullName: parsed.data.fullName,
    phone: cleanPhone,
  });

  revalidatePath("/", "layout");
  return { ok: true };
}

export async function logoutCustomer() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  revalidatePath("/", "layout");
}
