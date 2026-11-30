import type { IndexCode } from '../code/index-code.js';

export class ProjectRefreshes {
  private readonly pending = new Map<number, Promise<void>>();
  private closing = false;
  constructor(private readonly index: IndexCode['execute']) {}

  refresh(...args: Parameters<IndexCode['execute']>) {
    if (this.closing) return Promise.reject(new Error('Index workspace is closing'));
    const [id] = args;
    const previous = this.pending.get(id) ?? Promise.resolve();
    const work = previous.then(() => this.index(...args));
    const settled = work.then(
      () => {},
      () => {},
    );
    this.pending.set(id, settled);
    void settled.then(() => {
      if (this.pending.get(id) === settled) this.pending.delete(id);
    });
    return work;
  }

  async close() {
    this.closing = true;
    await Promise.all(this.pending.values());
  }
}
