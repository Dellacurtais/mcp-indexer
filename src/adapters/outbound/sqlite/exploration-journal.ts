import type { ChatProvider } from '../../../application/ports/interfaces/chat-provider.js';
import type {
  ExplorationJournal,
  ExplorationRecord,
} from '../../../application/ports/interfaces/exploration.js';
import type { CodeIndexDB } from './db.js';
export class SqliteExplorationJournal implements ExplorationJournal {
  constructor(private readonly db: CodeIndexDB) {}
  record(run: ExplorationRecord, provider: ChatProvider) {
    this.db.transaction(() => {
      this.db.insertExploreRun(run);
      if (run.costUsd > 0)
        this.db.insertCost({
          projectId: run.projectId,
          provider: provider.name,
          model: provider.model,
          operation: 'explore',
          inputTokens: run.inputTokens,
          outputTokens: run.outputTokens,
          costUsd: run.costUsd,
        });
    });
  }
}
