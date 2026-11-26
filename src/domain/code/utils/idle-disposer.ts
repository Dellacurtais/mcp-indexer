import type { IdleResource, IdleResourceOptions } from './interfaces/idle-disposer.js';

export function createIdleResource<T>(opts: IdleResourceOptions<T>): IdleResource<T> {
  let creating: Promise<T> | null = null;
  let resource: T | null = null;
  let active = 0;
  let generation = 0;
  let idleTimer: ReturnType<typeof setTimeout> | null = null;
  let disposing: Promise<void> | null = null;
  const idleWaiters: Array<() => void> = [];

  const clearIdleTimer = (): void => {
    if (idleTimer) {
      clearTimeout(idleTimer);
      idleTimer = null;
    }
  };

  const waitForIdle = (): Promise<void> =>
    active === 0
      ? Promise.resolve()
      : new Promise((r) => {
          idleWaiters.push(r);
        });

  const notifyIfIdle = (): void => {
    if (active !== 0) return;
    while (idleWaiters.length > 0) idleWaiters.shift()!();
  };

  /** Detach current resource and destroy it. Safe to race with a fresh create. */
  const destroyNow = async (reason: 'idle' | 'manual'): Promise<void> => {
    const res = resource;
    resource = null;
    creating = null;
    generation++;
    clearIdleTimer();
    if (res === null) return;
    try {
      await opts.destroy(res);
      console.error(`[idle-disposer] ${opts.name}: evicted (${reason})`);
      opts.onEvict?.(reason);
    } catch (e) {
      console.warn(
        `[idle-disposer] ${opts.name}: destroy failed: ${e instanceof Error ? e.message : String(e)}`,
      );
    }
  };

  const armIdleTimer = (): void => {
    if (opts.idleTtlMs <= 0 || active !== 0 || resource === null) return;
    clearIdleTimer();
    const gen = generation;
    idleTimer = setTimeout(() => {
      idleTimer = null;
      if (gen !== generation || active !== 0) return; // stale schedule or busy again
      void destroyNow('idle');
    }, opts.idleTtlMs);
    idleTimer.unref?.();
  };

  const getOrCreate = (): Promise<T> => {
    if (creating) return creating;
    // Definite-assignment: the closure only reads `attempt` after the first
    // await, by which point the assignment below has run.
    let attempt!: Promise<T>;
    attempt = (async () => {
      const res = await opts.create();
      if (creating === attempt) resource = res;
      return res;
    })();
    creating = attempt;
    // Do not memoize failures — reset so the next acquire retries.
    attempt.catch(() => {
      if (creating === attempt) {
        creating = null;
        resource = null;
      }
    });
    return attempt;
  };

  return {
    async acquire<R>(fn: (res: T) => Promise<R> | R): Promise<R> {
      while (disposing) await disposing;
      generation++;
      clearIdleTimer();
      active++;
      try {
        const res = await getOrCreate();
        return await fn(res);
      } finally {
        active--;
        notifyIfIdle();
        armIdleTimer();
      }
    },

    dispose(): Promise<void> {
      if (disposing) return disposing;
      disposing = (async () => {
        generation++;
        clearIdleTimer();
        const pending = creating;
        await waitForIdle();
        if (pending) {
          try {
            await pending;
          } catch {
            /* failed create — nothing to destroy */
          }
        }
        await destroyNow('manual');
      })().finally(() => {
        disposing = null;
      });
      return disposing;
    },

    isLoaded(): boolean {
      return resource !== null;
    },
  };
}
export type { IdleResource, IdleResourceOptions } from './interfaces/idle-disposer.js';
