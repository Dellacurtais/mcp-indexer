import type {
  EnrichmentStore,
  EnrichTarget,
  EnrichmentCost,
} from '../../../application/ports/interfaces/enrichment.js';
import type { CodeIndexDB } from './db.js';
export class SqliteEnrichmentStore implements EnrichmentStore {
  constructor(
    private readonly db: CodeIndexDB,
    private readonly id: number,
  ) {}
  count() {
    return this.db.getStats(this.id).file_count;
  }
  targets(limit: number) {
    return this.db.listEnrichTargets(this.id, limit);
  }
  file(t: EnrichTarget, data: Parameters<EnrichmentStore['file']>[1], cost: EnrichmentCost) {
    this.db.transaction(() => {
      this.db.setFileSemantic(this.id, t.path, { ...data, contentHash: t.content_hash });
      this.db.insertCost({ ...cost, projectId: this.id, operation: 'analysis', filePath: t.path });
    });
  }
  summary(text: string, cost: EnrichmentCost) {
    this.db.transaction(() => {
      this.db.setProjectSummary(this.id, text);
      this.db.insertCost({ ...cost, projectId: this.id, operation: 'analysis' });
    });
  }
}
