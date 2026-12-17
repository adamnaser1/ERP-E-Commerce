type SupabaseResult<T> = {
  data: T | null;
  error: { message?: string; details?: string; code?: string } | null;
};

/**
 * Returns true when a Supabase/PostgREST error was caused by a transient
 * network/socket failure (e.g. Node undici ECONNRESET or fetch failed).
 */
export function isTransientNetworkError(
  error: { message?: string; details?: string; code?: string } | null | undefined,
): boolean {
  if (!error) return false;
  const text = `${error.message ?? ""} ${error.details ?? ""} ${error.code ?? ""}`.toLowerCase();
  return (
    text.includes("fetch failed") ||
    text.includes("econnreset") ||
    text.includes("etimedout") ||
    text.includes("eai_again") ||
    text.includes("socket hang up") ||
    text.includes("timeout") ||
    text.includes("und_err") ||
    text.includes("network")
  );
}

/**
 * Retries a Supabase query/RPC when a transient network error occurs,
 * preventing spurious 404s or empty dashboard fallbacks.
 */
export async function withTransientRetry<T>(
  operation: () => PromiseLike<SupabaseResult<T>>,
  retries = 2,
): Promise<SupabaseResult<T>> {
  const exec = async (): Promise<SupabaseResult<T>> => {
    try {
      return await operation();
    } catch (err) {
      return {
        data: null,
        error: { message: err instanceof Error ? err.message : String(err) },
      };
    }
  };

  let result = await exec();
  for (let attempt = 0; attempt < retries; attempt++) {
    if (!result.error || !isTransientNetworkError(result.error)) {
      return result;
    }
    await new Promise((resolve) => setTimeout(resolve, 150 * (attempt + 1)));
    result = await exec();
  }
  return result;
}
