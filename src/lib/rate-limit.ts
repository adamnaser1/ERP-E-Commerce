import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Sliding-window rate limiter backed by the rate_limit_buckets Postgres table.
 *
 * Keys must NOT contain user-identifiable data (email, name).
 * Use hashed or opaque identifiers only (IP address is acceptable as it's
 * infrastructure data, not personal data under TN law — TODO(verify) with lawyer).
 *
 * @param key     Bucket key e.g. "login:ip:1.2.3.4"
 * @param windowSec  Window size in seconds
 * @param maxHits Max hits allowed in the window
 * @returns true if the request is allowed, false if rate-limited
 */
export async function checkRateLimit(
  key: string,
  windowSec: number,
  maxHits: number
): Promise<boolean> {
  try {
    const { data, error } = await createAdminClient().rpc("check_rate_limit", {
      p_key: key,
      p_window: windowSec,
      p_max: maxHits,
    });

    if (error) {
      // Fail open: a DB error must not DoS legitimate users.
      console.error("rate-limit DB error:", error.message);
      return true;
    }

    return data === true;
  } catch {
    // Fail open on any unexpected error.
    return true;
  }
}

/** Extract client IP from Next.js headers (x-forwarded-for or x-real-ip). */
export function getClientIp(headersFn: () => Promise<Headers> | Headers): string {
  // Caller must pass `await headers()` from next/headers.
  // This function is kept synchronous for composability; caller awaits headers().
  return "unknown";
}

export async function getClientIpFromHeaders(
  headersObj: Awaited<ReturnType<typeof import("next/headers").headers>>
): Promise<string> {
  const xff = headersObj.get("x-forwarded-for");
  if (xff) return xff.split(",")[0].trim();
  const realIp = headersObj.get("x-real-ip");
  if (realIp) return realIp.trim();
  return "unknown";
}

