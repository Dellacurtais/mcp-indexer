import type {
  DocHit,
  DocScope,
  DocSearchResult,
  Passage,
} from '../../domain/documentation/interfaces/model.js';
import { rankSections } from '../../domain/documentation/utils/section-ranking.js';
import type { SearchMode } from '../../domain/retrieval/profiles.js';
import { rrfMerge } from '../../domain/retrieval/utils/reciprocal-rank-fusion.js';
import { bounded } from '../../domain/retrieval/utils/text.js';
import type { DocumentRepository } from '../ports/interfaces/documentation.js';
import type { SemanticIndex } from '../retrieval/semantic-index.js';

export class QueryCollection {
  constructor(
    private readonly db: DocumentRepository,
    private readonly semantic: SemanticIndex,
  ) {}
  private accessible(scope: DocScope, requested?: string) {
    return this.db.collections(scope).filter((c) => !requested || c.name === requested);
  }
  async search(
    scope: DocScope,
    query: string,
    options: { collection?: string; limit?: number; mode?: SearchMode } = {},
  ): Promise<DocSearchResult> {
    if (!query.trim() || query.length > 4096) throw Error('Enter a query of 1 to 4096 characters');
    const limit = bounded(options.limit, 5, 100),
      mode = options.mode ?? 'hybrid',
      depth = Math.min(400, limit * 5);
    if (!['auto', 'fts', 'hybrid', 'vector'].includes(mode)) throw Error('Unknown search mode');
    const diagnostics: DocSearchResult['diagnostics'] = {
      requested: mode,
      lexical: 0,
      vector: 0,
      generations: [],
      degraded: [],
    };
    const lists: { items: { candidateId: string }[] }[] = [];
    const allowed = this.accessible(scope, options.collection);
    const byId = new Map<string, DocHit>();
    for (const c of allowed) {
      const local: { items: { candidateId: string }[] }[] = [];
      const refs = new Map<string, Passage>();
      const add = (ids: string[]) => local.push({ items: ids.map((candidateId) => ({ candidateId })) });
      if (mode !== 'vector') {
        const ids = this.db.lexical(c.id, query, depth);
        diagnostics.lexical += ids.length;
        add(ids);
      }
      if (mode !== 'fts') {
        const r = await this.semantic.query(`docs:${c.id}`, query, ['passage'], depth);
        if (r.error) diagnostics.degraded.push(c.name + ': ' + r.error);
        if (r.generation) diagnostics.generations.push(r.generation);
        const ids: string[] = [];
        for (const n of r.hits) {
          const [id, revision] = n.entity.split('@');
          const p = this.db.find(id, [c.id]);
          if (p && p.hash === revision) {
            ids.push(p.id);
            refs.set(p.id, p);
          }
        }
        diagnostics.vector += ids.length;
        add(ids);
        if (mode === 'vector' && r.error) {
          const ids = this.db.lexical(c.id, query, depth);
          diagnostics.lexical += ids.length;
          add(ids);
        }
      }
      const merged = rrfMerge(local, { limit: depth, k: limit });
      const candidates: { id: string; text: string }[] = [];
      for (const { candidateId } of merged) {
        const p = refs.get(candidateId) ?? this.db.find(candidateId, [c.id]);
        if (!p) continue;
        const { content, ...metadata } = p;
        byId.set(p.id, { ...metadata, collection: c.name, snippet: content.slice(0, 450) });
        candidates.push({ id: p.id, text: [p.title, p.heading, content].join('\n') });
      }
      let order = candidates.map((x) => x.id);
      if (mode === 'hybrid' || mode === 'auto') order = rankSections(order, byId);
      const profile = this.semantic.store.profile(`docs:${c.id}`);
      if (mode !== 'fts' && profile.reranker) {
        try {
          const ranked = await this.semantic.models.rerank(profile, query, candidates);
          order = [...new Set([...ranked, ...order])].filter((id) => byId.has(id));
        } catch (e) {
          diagnostics.degraded.push(c.name + ': reranking unavailable');
        }
      }
      lists.push({ items: order.map((candidateId) => ({ candidateId })) });
    }
    return { hits: rrfMerge(lists, { limit }).map((r) => byId.get(r.candidateId)!), diagnostics };
  }
  read(scope: DocScope, id: string, offset = 0, limit = 4000, radius = 0) {
    const p = this.db.find(
      id,
      this.accessible(scope).map((c) => c.id),
    );
    if (!p) throw Error('Passage unavailable in this scope');
    const start = bounded(offset, 0, Number.MAX_SAFE_INTEGER, 0),
      length = bounded(limit, 4000, 16000);
    const around = bounded(radius, 0, 2, 0);
    return {
      ...p,
      content: p.content.slice(start, start + length),
      next_offset: start + length < p.content.length ? start + length : null,
      neighbors: this.db
        .neighbors(p, around)
        .filter((n) => n.id !== p.id)
        .map((n) => ({ id: n.id, heading: n.heading, uri: n.uri, snippet: n.content.slice(0, 240) })),
    };
  }
  outline(
    scope: DocScope,
    opts: { collection?: string; source_id?: number; offset?: number; limit?: number } = {},
  ) {
    const allowed = this.accessible(scope, opts.collection);
    const start = bounded(opts.offset, 0, Number.MAX_SAFE_INTEGER, 0),
      limit = bounded(opts.limit, 50, 250);
    let rows: unknown[] = allowed;
    if (opts.source_id !== undefined) {
      const c = allowed.find((c) => this.db.sources(c.id).some((s) => s.id === opts.source_id));
      if (!c) throw Error('Source unavailable in this scope');
      const page = this.db.outline(c.id, opts.source_id, limit + 1, start);
      return { items: page.slice(0, limit), next_offset: page.length > limit ? start + limit : null };
    } else if (opts.collection) rows = allowed.flatMap((c) => this.db.sources(c.id));
    return {
      items: rows.slice(start, start + limit),
      next_offset: start + limit < rows.length ? start + limit : null,
    };
  }
}
