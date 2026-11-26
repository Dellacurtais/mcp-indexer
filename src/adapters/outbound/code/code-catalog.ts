import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { CodeCorpus, CodeOptions } from '../../../application/ports/interfaces/code-corpus.js';
import type { DBSymbol, HybridSearchResult, SearchType } from '../../../domain/code/interfaces/index.js';
import { codeNamespace } from '../../../domain/code/vector-namespace.js';
import type { IndexItem, Neighbor, VectorKind } from '../../../domain/retrieval/profiles.js';
import { digest, ftsQuery } from '../../../domain/retrieval/utils/text.js';
import type { EmbeddingService } from '../models/providers/embeddings.js';
import type { CodeIndexDB } from '../sqlite/db.js';
import type { VectorStore } from '../vector-stores/factory.js';
import { expandGraph } from './graph-expansion-source.js';
import { windows, words } from './utils/code-catalog.js';

export class CodeCatalog implements CodeCorpus {
  constructor(
    private readonly db: CodeIndexDB,
    private readonly oldEmbedding: () => EmbeddingService,
    private readonly oldStore: () => VectorStore | null,
  ) {}
  hydrate(id: number, entity: string) {
    const [key, hash] = entity.slice(2).split('@');
    const ref = Number(key);
    if (entity.startsWith('f:')) {
      const file = this.db.getFileById(ref, id);
      return !hash || file?.content_hash === hash ? file : undefined;
    }
    const symbol = this.db.getSymbolById(ref, id);
    if (!hash || !symbol) return symbol;
    return this.db.getFileById(symbol.file_id, id)?.content_hash === hash ? symbol : undefined;
  }
  graph(id: number, primary: HybridSearchResult[], type: SearchType) {
    return expandGraph(this.db, id, primary, type);
  }
  lexical(id: number, text: string, type: SearchType, limit: number, options: CodeOptions) {
    const found = new Map<string, HybridSearchResult>();
    for (const join of ['AND', 'OR'] as const) {
      const query = ftsQuery(text, join);
      if (!query) break;
      const add = (item: HybridSearchResult['data'], kind: 'symbol' | 'file') => {
        const key = kind + item.id;
        if (found.has(key)) return;
        found.set(key, {
          data: item,
          type: kind,
          id: item.id,
          score: 1 / (1 + found.size),
          fts_rank: found.size + 1,
          vector_score: null,
        });
      };
      if (type !== 'files') this.db.searchSymbols(id, query, limit).forEach((s) => add(s, 'symbol'));
      if (type !== 'symbols') {
        this.db.searchFiles(id, query, limit, options).forEach((f) => add(f, 'file'));
        this.db.searchFileContents(id, query, limit).forEach((f) => {
          const file = this.db.getFileById(f.id, id);
          if (file) add(file, 'file');
        });
      }
      if (found.size >= limit) break;
    }
    return [...found.values()]
      .sort((a, b) => Number((b.data as DBSymbol).name === text) - Number((a.data as DBSymbol).name === text))
      .slice(0, limit);
  }
  async items(id: number, root: string): Promise<IndexItem[]> {
    const items: IndexItem[] = [];
    const add = (key: string, entity: string, kind: VectorKind, text: string) =>
      items.push({ key, entity, kind, text, hash: digest(text) });
    for (const f of this.db.listFiles(id)) {
      const body = await readFile(join(root, f.path), 'utf8');
      if (digest(body) !== f.content_hash) throw Error('File changed during indexing: ' + f.path);
      const lines = body.split(/\r?\n/);
      const syms = this.db.getSymbolsByFile(id, f.path);
      add(
        'f:' + f.id,
        'f:' + f.id + '@' + f.content_hash,
        'file',
        [
          words(f.path),
          f.summary ?? '',
          syms
            .slice(0, 32)
            .map((s) => words(s.name))
            .join(' '),
          body.slice(0, 550),
        ].join('\n'),
      );
      for (const s of syms) {
        const ref = 's:' + s.id;
        const label = [
          s.name,
          words(s.name),
          s.kind,
          s.signature,
          s.comment,
          words(f.path),
          f.summary,
          body
            .match(/^\s*\/\*\*?([\s\S]+?)\*\//)?.[1]
            ?.replace(/\n\s*\*\s?/g, ' ')
            .trim()
            .slice(0, 350),
        ]
          .filter(Boolean)
          .join('\n');
        const entity = ref + '@' + f.content_hash;
        add(ref, entity, 'symbol', label);
        const start = Math.max(0, (s.line ?? 1) - 1),
          end = s.end_line ?? Math.min(lines.length, start + 12);
        const excerpt = lines.slice(start, end).join('\n');
        windows(excerpt).forEach((slice, i) => {
          if (slice.trim()) add(ref + ':body:' + i, entity, 'symbol_body', label + '\n' + slice);
        });
        if (s.parent) {
          const peers = syms
            .filter((p) => p.id !== s.id && p.parent === s.parent)
            .slice(0, 4)
            .map((p) => words(p.name));
          if (peers.length)
            add(ref + ':group', entity, 'symbol_group', [label, s.parent, ...peers].join('\n'));
        }
      }
    }
    return items;
  }
  async legacy(
    id: number,
    name: string,
    text: string,
    kinds: VectorKind[],
    limit: number,
  ): Promise<Neighbor[]> {
    const coverage = this.db.getEmbeddingCoverage(id);
    if (!coverage.files_embedded && !coverage.symbols_embedded)
      throw Error('No published semantic generation');
    const original = this.oldStore();
    if (!original) throw Error('Legacy vector store unavailable');
    const store = this.db.codeVectorStoreFor(id, original) ?? original;
    const { vector } = await this.oldEmbedding().embedQuery(text);
    const best = new Map<string, Neighbor>();
    for (const kind of kinds) {
      const matches = await store.search(vector, {
        namespace: codeNamespace(name),
        topK: Math.min(4096, limit * 5),
        filter: { type: kind },
      });
      for (const m of matches) {
        const entity = (kind === 'file' ? 'f:' : 's:') + m.metadata.ref_id;
        if (m.metadata.ref_id && (best.get(entity)?.score ?? -1) < m.score)
          best.set(entity, { entity, score: m.score, hash: '', kind });
      }
    }
    return [...best.values()].sort((a, b) => b.score - a.score).slice(0, limit);
  }
}
