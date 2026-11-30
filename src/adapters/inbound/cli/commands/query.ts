import type { ProjectSearchActions } from '../../../../application/ports/interfaces/project-search.js';
import type { SearchMode, SearchType } from '../../../../domain/code/interfaces/index.js';
import { writeLine } from './utils/query-output.js';
import type { SearchOpts } from './interfaces/query.js';

export async function runSearch(search: ProjectSearchActions, query: string, root: string, opts: SearchOpts) {
  const response = await search.search({
    rootPath: root,
    query,
    mode: opts.mode as SearchMode,
    type: opts.type as SearchType,
    limit: opts.limit === undefined ? undefined : Number(opts.limit),
    languages: opts.lang,
    excludeLanguages: opts.excludeLang,
  });
  if (response.error) return writeLine(`not indexed: ${root}\n  run:  code-context index "${root}"`);
  if (!response.results.length) return writeLine('No results.');
  response.results.forEach((hit, i) => {
    const tag = hit.score > 0 ? `[${hit.score.toFixed(2)}]` : `#${i + 1}`;
    if (hit.type === 'file') writeLine(`[file]   ${hit.data.path}  (${hit.data.language})  ${tag}`);
    else
      writeLine(
        `[symbol] ${hit.data.file_path}:${hit.data.line ?? '?'}  ${hit.data.kind} ${hit.data.name}  ${tag}`,
      );
  });
}
