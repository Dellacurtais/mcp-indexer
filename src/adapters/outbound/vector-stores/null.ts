import type { VectorStore } from '../../../application/ports/interfaces/legacy-vector-store.js';
import type { VectorMatch, VectorRecord } from '../../../domain/code/interfaces/index.js';

/**
 * Null vector store — used when no embedding config is active. Makes callers
 * unconditional (no null checks) and degrades search cleanly to FTS-only.
 */
export class NullVectorStore implements VectorStore {
  async upsert(_records: VectorRecord[]): Promise<number> {
    return 0;
  }
  async search(
    _q: number[],
    _opts?: { topK?: number; filter?: Record<string, string> },
  ): Promise<VectorMatch[]> {
    return [];
  }
  async deleteByIds(_ids: string[]): Promise<number> {
    return 0;
  }
  async isAvailable(): Promise<boolean> {
    return false;
  }
}
