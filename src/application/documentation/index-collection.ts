import type { Collection } from '../../domain/documentation/interfaces/model.js';
import { SectionChunker } from '../../domain/documentation/section-chunker.js';
import { passageVectors } from '../../domain/documentation/utils/passage-vectors.js';
import type { DocumentRepository, SourceReader } from '../ports/interfaces/documentation.js';
import type { SemanticIndex } from '../retrieval/semantic-index.js';

export class IndexCollection {
  constructor(
    private readonly db: DocumentRepository,
    private readonly local: SourceReader,
    private readonly web: SourceReader,
    private readonly semantic: SemanticIndex,
  ) {}
  async execute(collection: Collection, embeddings = true, signal?: AbortSignal) {
    const errors: string[] = [];
    for (const source of this.db.sources(collection.id)) {
      signal?.throwIfAborted();
      const ticket = this.db.sourceStart(source.id);
      try {
        const pages = await (source.kind === 'web' ? this.web : this.local).read(source, signal);
        const empty = pages.filter((p) => !p.markdown.trim()).length;
        if (empty) throw Error(empty + ' page(s) have no extractable text');
        const passages = new SectionChunker().split(source, pages);
        signal?.throwIfAborted();
        this.db.reconcile(source, ticket, passages);
      } catch (error) {
        const reason = error instanceof Error ? error.message : String(error);
        this.db.failed(source.id, ticket, reason);
        errors.push(source.uri + ' — ' + reason);
        signal?.throwIfAborted();
      }
    }
    const scope = `docs:${collection.id}` as const;
    const revision = this.semantic.store.revision(scope);
    const passages = this.db.passages(collection.id);
    let generation: number | undefined,
      embedded = 0;
    if (embeddings) {
      const items = passageVectors(passages);
      try {
        const r = await this.semantic.rebuild(`docs:${collection.id}`, items, signal, undefined, revision);
        generation = r.id;
        embedded = r.embedded;
      } catch (error) {
        signal?.throwIfAborted();
        errors.push('Semantics: ' + (error instanceof Error ? error.message : String(error)));
      }
    }
    return { collection: collection.name, passages: passages.length, generation, embedded, errors };
  }
}
