import createMiddleware from "next-intl/middleware";
import type { NextRequest } from "next/server";
import { routing } from "@/i18n/routing";
import { updateSession } from "@/lib/supabase/proxy";

const intl = createMiddleware(routing);

// Next.js 16: proxy.ts replaces middleware.ts.
export async function proxy(request: NextRequest) {
  const response = intl(request);        // 1) locale negotiation + redirect
  const finalResponse = await updateSession(request, response); // 2) refresh auth cookies

  // 3) Security headers on every response
  const nonce = generateNonce();
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
  const supabaseHost = supabaseUrl ? new URL(supabaseUrl).host : "";

  // Content-Security-Policy:
  // - script-src: self + nonce (no unsafe-inline, no unsafe-eval)
  //   Turnstile needs challenges.cloudflare.com
  // - style-src: self + unsafe-inline (Tailwind inlines CSS; TODO: move to nonce when build supports it)
  // - img-src: self + data: + supabase storage
  // - connect-src: self + supabase (auth/db/storage calls from browser)
  // - frame-src: challenges.cloudflare.com (Turnstile iframe)
  const csp = [
    `default-src 'self'`,
    `script-src 'self' 'nonce-${nonce}' https://challenges.cloudflare.com`,
    `style-src 'self' 'unsafe-inline'`,
    `img-src 'self' data: blob: https://${supabaseHost} https://images.unsplash.com`,
    `font-src 'self' data:`,
    `connect-src 'self' https://${supabaseHost} wss://${supabaseHost} https://challenges.cloudflare.com`,
    `frame-src https://challenges.cloudflare.com`,
    `object-src 'none'`,
    `base-uri 'self'`,
    `form-action 'self'`,
    `frame-ancestors 'none'`,
    `upgrade-insecure-requests`,
  ].join("; ");

  finalResponse.headers.set("Content-Security-Policy", csp);
  finalResponse.headers.set("X-Content-Type-Options", "nosniff");
  finalResponse.headers.set("X-Frame-Options", "DENY");
  finalResponse.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  finalResponse.headers.set(
    "Permissions-Policy",
    "camera=(self), microphone=(), geolocation=(), payment=(self)"
  );
  // Pass nonce to the app via a custom response header (read in layout)
  finalResponse.headers.set("x-nonce", nonce);

  return finalResponse;
}

export const config = {
  matcher: "/((?!api|trpc|_next|_vercel|.*\\..*).*)",
};

/** Generate a cryptographically random base64 nonce (16 bytes = 128 bits). */
function generateNonce(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return btoa(String.fromCharCode(...bytes));
}
