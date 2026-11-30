import { LocalCodeSource } from '../../adapters/outbound/filesystem/local-code-source.js';
import { SqliteEnrichmentStore } from '../../adapters/outbound/sqlite/enrichment-store.js';
import { priceFor } from '../../adapters/outbound/models/enrichment/analysis.js';
import { EnrichProject } from '../../application/code/enrich-project.js';
import { createAnalysisService } from '../enrichment-provider.js';
import { openProject, resolveRoot } from '../workspace.js';

export function createEnrichment() {
  const files = new LocalCodeSource();
  return new EnrichProject((input) => {
    const root = resolveRoot(input),
      opened = openProject(root, { noEmbeddings: true });
    return {
      root,
      name: opened.project.name,
      store: new SqliteEnrichmentStore(opened.db, opened.project.id),
      read: (path) => files.read(root, path),
      estimate: (options) => {
        const provider = createAnalysisService({ ...options, store: opened.providerStore });
        const model =
          provider?.model ??
          options.model ??
          process.env.CODE_CONTEXT_ANALYSIS_MODEL ??
          'amazon.titan-text-express-v1';
        return { model, price: provider?.price() ?? priceFor(model) };
      },
      defaultBudget: Number(process.env.MCP_INDEX_BUDGET ?? '1'),
      provider: (options) => createAnalysisService({ ...options, store: opened.providerStore }),
      close: () => opened.close(),
    };
  });
}
