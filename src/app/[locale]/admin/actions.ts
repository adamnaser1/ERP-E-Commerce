"use server";
import { z } from "zod";
import { headers } from "next/headers";
import { getLocale } from "next-intl/server";
import { redirect } from "@/i18n/navigation";
import { createClient } from "@/lib/supabase/server";
import { checkRateLimit, getClientIpFromHeaders } from "@/lib/rate-limit";
import { verifyTurnstile } from "@/lib/turnstile";

const loginSchema = z.object({
  email: z.string().email().max(254),
  password: z.string().min(8).max(200),
  "cf-turnstile-response": z.string().optional(),
});

export async function loginAction(
  _prev: { error?: string } | null,
  formData: FormData,
): Promise<{ error?: string }> {
  const hdrs = await headers();
  const ip = await getClientIpFromHeaders(hdrs);

  // Rate limit: 10 attempts per 10-minute window per IP, 20 per tenant/email
  const [ipAllowed, emailAllowed] = await Promise.all([
    checkRateLimit(`login:ip:${ip}`, 600, 10),
    checkRateLimit(`login:email:${formData.get("email")}`, 600, 20),
  ]);

  if (!ipAllowed || !emailAllowed) {
    // Generic message — do not reveal which limit was hit
    return { error: "rate_limited" };
  }

  // Verify Turnstile (skipped in dev if key not set)
  const turnstileToken = formData.get("cf-turnstile-response")?.toString();
  const turnstileOk = await verifyTurnstile(turnstileToken);
  if (!turnstileOk) return { error: "captcha_failed" };

  const parsed = loginSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
    "cf-turnstile-response": turnstileToken,
  });
  if (!parsed.success) return { error: "invalid" };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({
    email: parsed.data.email,
    password: parsed.data.password,
  });
  if (error) return { error: "invalid" }; // same message for unknown email / wrong password

  return redirect({ href: "/admin", locale: await getLocale() }); // guard sends to MFA if needed
}

export async function signOutAction() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  return redirect({ href: "/admin/login", locale: await getLocale() });
}
