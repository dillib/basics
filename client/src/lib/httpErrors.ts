/** apiRequest/getQueryFn errors start with the HTTP status ("404: …"). */
export function isNotFoundError(error: unknown): boolean {
  return /^404\b/.test((error as Error | null)?.message ?? "");
}

/**
 * Retry rule for a lesson fetch: a 404 is an answer, not a hiccup, so show
 * "not found" at once; anything else (rate limit, network) retries twice.
 */
export function retryUnlessNotFound(failureCount: number, error: unknown): boolean {
  return !isNotFoundError(error) && failureCount < 2;
}
