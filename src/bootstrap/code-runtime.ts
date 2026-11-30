import { StructuralIndexer } from '../adapters/outbound/code-index/structural-indexer.js';
import { CodeCatalog } from '../adapters/outbound/code/code-catalog.js';
import { createEmbeddingService } from '../adapters/outbound/models/providers/embeddings.js';
import { HypotheticalCode } from '../adapters/outbound/models/query-expander.js';
import type { CodeIndexDB } from '../adapters/outbound/sqlite/db.js';
import type { ProviderStore } from '../adapters/outbound/sqlite/provider-store.js';
import { createVectorStore } from '../adapters/outbound/vector-stores/factory.js';
import { IndexCode } from '../application/code/index-code.js';
import { SearchCode } from '../application/code/search-code.js';
import type { ModelPort } from '../application/ports/interfaces/semantic-index.js';
import { RagRuntime } from './rag.js';

export class CodeRuntime {
  readonly rag: RagRuntime;
  readonly search: SearchCode;
  readonly index: IndexCode['execute'];
  constructor(db: CodeIndexDB, providers: ProviderStore, embeddingsEnabled = true, models?: ModelPort) {
    this.rag = new RagRuntime(db, models);
    let legacyEmbedding: ReturnType<typeof createEmbeddingService> | undefined;
    let legacyVectors: ReturnType<typeof createVectorStore> | undefined;
    const catalog = new CodeCatalog(
      db,
      () => (legacyEmbedding ??= createEmbeddingService(providers)),
      () => (legacyVectors === undefined ? (legacyVectors = createVectorStore(providers)) : legacyVectors),
    );
    const expander =
      process.env.RAG_HYDE_ENDPOINT && process.env.RAG_HYDE_MODEL
        ? new HypotheticalCode(process.env.RAG_HYDE_ENDPOINT, process.env.RAG_HYDE_MODEL)
        : undefined;
    this.search = new SearchCode(
      catalog,
      this.rag.semantic,
      expander,
      process.env.MCP_PIPELINES_GRAPH_EXPANSION === '1',
      embeddingsEnabled,
    );
    const indexer = new IndexCode(new StructuralIndexer(db), catalog, this.rag.semantic);
    this.index = indexer.execute.bind(indexer);
  }
}
