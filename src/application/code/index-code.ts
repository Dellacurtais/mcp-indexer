import type { CodeCorpus } from '../ports/interfaces/code-corpus.js';
import type { StructureIndex } from '../ports/interfaces/structure-index.js';
import type { SemanticIndex } from '../retrieval/semantic-index.js';

export class IndexCode {
  constructor(
    private readonly structure: StructureIndex,
    private readonly corpus: CodeCorpus,
    private readonly semantic: SemanticIndex,
  ) {}
  async execute(
    id: number,
    root: string,
    embeddings: boolean,
    progress?: (done: number, total: number) => void,
  ) {
    const scope = `code:${id}` as const;
    const revision = this.semantic.store.advance(scope);
    const files = await this.structure.refresh(id, root);
    if (!embeddings) return { files, semantic: null };
    const items = await this.corpus.items(id, root);
    return { files, semantic: await this.semantic.rebuild(scope, items, undefined, progress, revision) };
  }
}
