/**
 * Lazy resource with idle-TTL eviction and transparent re-creation.
 *
 * Wraps something expensive to keep in memory (an ONNX session, a pool of
 * WASM parsers) so that it is created on first use, shared by concurrent
 * users, and destroyed after `idleTtlMs` without callers — the next
 * `acquire` re-creates it transparently. Designed for long-lived desktop
 * processes where "loaded forever after first use" is the leak.
 *
 * Concurrency contract:
 *  - `acquire` holds a refcount for the duration of `fn`; the resource is
 *    NEVER destroyed while any `fn` is in flight (destroying a native
 *    session mid-call crashes the process, not just the promise).
 *  - Concurrent first uses share one in-flight `create()`.
 *  - A failed `create()` is not memoized — the next `acquire` retries.
 *  - The idle timer is unref'd: an armed TTL never keeps the process alive.
 *  - `dispose()` (manual eviction / shutdown) waits for in-flight users,
 *    then destroys; it is idempotent and the resource may be re-acquired
 *    afterwards (callers at shutdown simply never acquire again).
 *  - A generation counter guards the timer callback against the ABA race
 *    (timer fires after a newer acquire/destroy already changed the world).
 */

export interface IdleResourceOptions<T> {
  /** Label used in logs (e.g. `local-embeddings`). */
  name: string;
  /** Idle eviction TTL in ms. 0 (or negative) = never evict by idleness. */
  idleTtlMs: number;
  create: () => Promise<T>;
  destroy: (res: T) => Promise<void> | void;
  /** Test/telemetry hook, called after a successful destroy. */
  onEvict?: (reason: 'idle' | 'manual') => void;
}

export interface IdleResource<T> {
  /** Run `fn` holding the resource; creates it lazily; blocks eviction while running. */
  acquire<R>(fn: (res: T) => Promise<R> | R): Promise<R>;
  /** Manual eviction (shutdown). Waits for in-flight users; idempotent. */
  dispose(): Promise<void>;
  isLoaded(): boolean;
}
