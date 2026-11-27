import type { DBFile, DBSymbol, HybridSearchResult } from '../../domain/code/interfaces/index.js';
import { languageIdForPath } from '../../domain/code/utils/language-id.js';
import type { Neighbor, VectorKind } from '../../domain/retrieval/profiles.js';
import { planQuery } from '../../domain/retrieval/utils/plan-query.js';
import { rrfMerge } from '../../domain/retrieval/utils/reciprocal-rank-fusion.js';
import { searchOptions } from './utils/search-options.js';
import { MAX_CODE_QUERY_LENGTH } from './constants/search.js';
import type {
  CodeCorpus,
  CodeQueryOptions,
  QueryExpander,
  SearchDiagnostics,
} from '../ports/interfaces/code-corpus.js';
import type { SemanticIndex } from '../retrieval/semantic-index.js';
export class SearchCode {
  constructor(
    private readonly corpus: CodeCorpus,
    private readonly semantic: SemanticIndex,
    private readonly expander?: QueryExpander,
    private readonly graphEnabled = false,
    private readonly embeddingsEnabled = true,
  ) {}
  async search(id: number, name: string, query: string, options?: CodeQueryOptions) {
    return (await this.searchWithDiag(id, name, query, options)).results;
  }
  async searchWithDiag(id: number, name: string, query: string, input: CodeQueryOptions = {}) {
    if (!query.trim() || query.length > MAX_CODE_QUERY_LENGTH)
      throw Error('Enter a query of 1 to 4096 characters');
    const { options, limit, rankingLimit, depth } = searchOptions(input);
    const { type } = options;
    const plan = planQuery(query),
      mode = !this.embeddingsEnabled
        ? 'fts'
        : options.mode && options.mode !== 'auto'
          ? options.mode
          : plan.mode;
    const diagnostics: SearchDiagnostics = {
      embeddingAvailable: true,
      vectorAvailable: true,
      plannerMode: mode,
      plannerReason: plan.reason,
    };
    const rank = (rows: HybridSearchResult[]) =>
      rows.map((r) => ({ ...r, candidateId: r.type + ':' + r.id }));
    const bodyMatches = new Map<number, Neighbor>();
    const channels: { items: ReturnType<typeof rank>; weight: number }[] = [];
    const lexical = () => {
      const rows = this.corpus.lexical(id, query, type, depth, options);
      diagnostics.ftsCount = rows.length;
      channels.push({ items: rank(rows), weight: 1 });
    };
    if (mode !== 'vector') lexical();
    const scope = `code:${id}` as const;
    if (mode !== 'fts') {
      const kinds: VectorKind[] = type === 'files' ? ['file'] : ['symbol', 'symbol_body', 'symbol_group'];
      if (type === 'all') kinds.push('file');
      const variants = [query];
      if (this.expander && plan.mode === 'hybrid') {
        try {
          const extra = await this.expander.expand(query);
          if (extra && extra !== query) variants.push(extra);
        } catch (e) {
          diagnostics.expansionError = e instanceof Error ? e.message : String(e);
        }
      }
      diagnostics.queryVariants = variants;
      for (const variant of variants) {
        try {
          const active = this.semantic.store.active(scope);
          const report = active
            ? await this.semantic.query(scope, variant, kinds, depth)
            : {
                hits: await this.corpus.legacy(id, name, variant, kinds, depth),
                error: undefined,
                generation: undefined,
              };
          if (report.error) throw Error(report.error);
          diagnostics.generation = report.generation;
          const rows: HybridSearchResult[] = [];
          for (const n of report.hits) {
            const data = this.corpus.hydrate(id, n.entity);
            if (data) {
              if (n.kind === 'symbol_body' && n.itemKey && n.score > (bodyMatches.get(data.id)?.score ?? -1))
                bodyMatches.set(data.id, n);
              rows.push({
                type: n.entity.startsWith('f:') ? 'file' : 'symbol',
                id: data.id,
                data,
                fts_rank: null,
                vector_score: n.score,
                score: n.score,
              });
            }
          }
          diagnostics.vectorRawMatches = (diagnostics.vectorRawMatches ?? 0) + report.hits.length;
          diagnostics.vectorRehydrated = rows.length;
          channels.push({ items: rank(rows), weight: plan.mode === 'hybrid' ? 4 : 1 });
        } catch (e) {
          diagnostics.vectorError = e instanceof Error ? e.message : String(e);
          if (mode === 'vector' && !channels.length) lexical();
        }
      }
    }
    if (this.graphEnabled && mode === 'hybrid') {
      const neighbors = this.corpus.graph(id, rrfMerge(channels, { limit: depth, k: rankingLimit }), type);
      diagnostics.graphExpansionCount = neighbors.length;
      channels.push({ items: rank(neighbors), weight: 0.4 });
    }
    let merged = rrfMerge(channels, { limit: depth, k: rankingLimit }).map((r) => ({
      ...r,
      score: r.rrfScore,
    }));
    const profile = this.semantic.store.profile(scope);
    if (profile.reranker && mode === 'hybrid' && merged.length > 1) {
      try {
        const byId = new Map(merged.map((r) => [r.candidateId, r]));
        const matches = merged.flatMap((hit) => {
          const neighbor = bodyMatches.get(hit.id);
          return hit.type === 'symbol' && neighbor ? [{ symbol: hit.data as DBSymbol, neighbor }] : [];
        });
        const bodies = matches.length
          ? await this.corpus.matchedBodies(id, matches)
          : new Map<number, string>();
        diagnostics.rerankBodyCount = bodies.size;
        const order = await this.semantic.models.rerank(
          profile,
          query,
          merged.map((r) => ({
            id: r.candidateId,
            text:
              r.type === 'file'
                ? (r.data as DBFile).path
                : [(r.data as DBSymbol).signature, (r.data as DBSymbol).comment, bodies.get(r.id)]
                    .filter(Boolean)
                    .join('\n'),
          })),
        );
        merged = [...new Set([...order, ...byId.keys()])].flatMap((k) => (byId.has(k) ? [byId.get(k)!] : []));
      } catch (e) {
        diagnostics.rerankError = e instanceof Error ? e.message : String(e);
      }
    }
    if (plan.mode === 'hybrid' && mode !== 'fts') {
      const seen = new Set<string>();
      const first: typeof merged = [],
        rest: typeof merged = [];
      for (const hit of merged) {
        const path = hit.type === 'file' ? (hit.data as DBFile).path : (hit.data as DBSymbol).file_path;
        if (seen.has(path)) rest.push(hit);
        else {
          seen.add(path);
          first.push(hit);
        }
      }
      merged = [...first, ...rest];
    }
    diagnostics.rankedCandidates = merged.length;
    const results = merged
      .filter((r) => {
        const rawLanguage =
          r.type === 'file' ? (r.data as DBFile).language : languageIdForPath((r.data as DBSymbol).file_path);
        const lang = rawLanguage.toLowerCase();
        return (
          (!options.languages?.length || options.languages.includes(lang)) &&
          !options.excludeLanguages?.includes(lang)
        );
      })
      .slice(0, limit);
    return { results, diagnostics };
  }
}
