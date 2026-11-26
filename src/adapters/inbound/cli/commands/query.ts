import { disposeIndexerProcessResources } from '../../../../bootstrap/indexing/dispose.js';
import { withProjectSearch } from '../../../../bootstrap/utils/with-project-search.js';
import { writeLine, languageSet } from './utils/query-output.js';
import { log, resolveRoot } from '../../../../bootstrap/workspace.js';
import { languageIdForPath } from '../../../../domain/code/utils/language-id.js';
import type { SearchOpts } from './interfaces/query.js';

/** `search <query> [root]` — query the index and print ranked hits. */
export async function runSearch(query: string, rootArg: string | undefined, opts: SearchOpts): Promise<void> {
  const root = resolveRoot(rootArg ?? process.cwd());
  try {
    await withProjectSearch(root, async (session) => {
      try {
        if (!session.fileCount) {
          writeLine(`not indexed: ${root}\n  run:  code-context index "${root}"`);
          return;
        }
        const limit = opts.limit ? Math.max(1, Number(opts.limit)) : 15;
        const include = languageSet(opts.lang);
        const exclude = languageSet(opts.excludeLang);
        const hasLangFilter = include.size > 0 || exclude.size > 0;
        const searchType = (opts.type as 'files' | 'symbols' | 'all') ?? 'all';
        const filterInSql = hasLangFilter && searchType === 'files';
        const raw = await session.search(query, {
          mode: (opts.mode as 'auto' | 'fts' | 'vector' | 'hybrid') ?? 'auto',
          type: searchType,
          limit: hasLangFilter && !filterInSql ? Math.min(limit * 5, 100) : limit,
          languages: include.size ? [...include] : undefined,
          excludeLanguages: exclude.size ? [...exclude] : undefined,
        });
        const results = hasLangFilter
          ? raw
              .filter((r) => {
                const d = r.data as unknown as Record<string, unknown>;
                const p = String((r.type === 'file' ? d.path : d.file_path) ?? '');
                const lang = (
                  r.type === 'file' && typeof d.language === 'string' ? d.language : languageIdForPath(p)
                ).toLowerCase();
                if (include.size > 0 && !include.has(lang)) return false;
                if (exclude.has(lang)) return false;
                return true;
              })
              .slice(0, limit)
          : raw;
        if (results.length === 0) {
          writeLine('No results.');
          return;
        }
        results.forEach((r, i) => {
          const d = r.data as unknown as Record<string, unknown>;
          // Show the rerank/RRF score when meaningful; FTS-only matches score 0, so
          // fall back to the 1-based rank instead of a noisy "[0.00]".
          const tag = r.score > 0 ? `[${r.score.toFixed(2)}]` : `#${i + 1}`;
          if (r.type === 'file') {
            writeLine(`[file]   ${String(d.path)}  (${String(d.language)})  ${tag}`);
          } else {
            writeLine(
              `[symbol] ${String(d.file_path)}:${d.line ?? '?'}  ${String(d.kind)} ${String(d.name)}  ${tag}`,
            );
          }
        });
      } catch (e) {
        log(`search error: ${e instanceof Error ? e.message : String(e)}`);
      }
    });
  } finally {
    try {
      await disposeIndexerProcessResources();
    } catch {
      /* ignore */
    }
  }
}

export type { SearchOpts } from './interfaces/query.js';
