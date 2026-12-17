import "server-only";

/**
 * Cloudflare Turnstile server-side token verification.
 *
 * Set env vars:
 *   NEXT_PUBLIC_TURNSTILE_SITE_KEY  – used in the browser widget (public)
 *   TURNSTILE_SECRET_KEY            – used here for verification (private, server only)
 *
 * During development / when secret key is not set, verification is skipped (returns true).
 * In production you MUST set both env vars.
 *
 * Docs: https://developers.cloudflare.com/turnstile/get-started/server-side-validation/
 */

interface TurnstileResponse {
  success: boolean;
  "error-codes"?: string[];
}

export async function verifyTurnstile(token: string | null | undefined): Promise<boolean> {
  const secret = process.env.TURNSTILE_SECRET_KEY;
  const siteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;

  // Skip verification if Turnstile is not fully configured or dev bypass is enabled
  if (!secret || !siteKey || secret === "TURNSTILE_DEV_BYPASS") {
    return true;
  }

  // Always skip verification in local development so testing is never blocked
  if (process.env.NODE_ENV !== "production" || token === "dev-localhost-bypass" && process.env.NODE_ENV !== "production") {
    console.warn("[Turnstile] Bypassing verification in dev mode.");
    return true;
  }

  if (!token) return false;

  try {
    const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ secret, response: token }),
      // 5-second timeout — do not block user requests on slow Cloudflare
      signal: AbortSignal.timeout(5_000),
    });

    if (!res.ok) {
      console.error("Turnstile siteverify HTTP error:", res.status);
      return false;
    }

    const data = (await res.json()) as TurnstileResponse;
    if (data.success !== true) {
      console.warn("[Turnstile] siteverify rejected:", data["error-codes"]);
    }
    return data.success === true;
  } catch (err) {
    console.error("Turnstile verification failed:", err);
    return false;
  }
}

