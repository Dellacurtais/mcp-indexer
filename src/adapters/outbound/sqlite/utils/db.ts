/** Short-TTL caches for the synchronous reads that freeze the main thread on
 *  project open. Bounded staleness self-heals against cross-process worker
 *  writes (see read-cache.ts); main-side writes invalidate eagerly. */
export const numEnv = (name: string, fallback: number): number => {
  const n = Number(process.env[name]); // NaN-safe: a garbage value falls back, not to NaN (which would disable the cache)
  return Number.isFinite(n) ? n : fallback;
};
