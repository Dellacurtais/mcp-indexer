import type { HybridSearchResult } from '../../../../../domain/code/interfaces/index.js';
import type { SearchDiagnostics } from '../../../../../application/ports/interfaces/code-corpus.js';
import type { TextSearchResult } from '../../../../../application/ports/interfaces/text-search.js';
import { renderDegradedTrailer } from '../search-diagnostics.js';
export function renderSearch(results: HybridSearchResult[], diagnostics: SearchDiagnostics) {
  const body = results
    .map((r) => {
      const d = r.data;
      if (!('file_path' in d)) {
        const concepts = (() => {
          try {
            return JSON.parse(d.concepts ?? '[]').join(', ');
          } catch {
            return '';
          }
        })();
        return [
          `## [file] ${d.path} (score: ${r.score.toFixed(3)})`,
          `Language: ${d.language} | Lines: ${d.line_count} | Complexity: ${d.complexity}${d.layer && d.layer !== 'unknown' ? ` | Layer: ${d.layer}` : ''}`,
          `Summary: ${d.summary ?? ''}`,
          concepts ? `Concepts: ${concepts}` : '',
        ]
          .filter(Boolean)
          .join('\n');
      }
      return [
        `## [symbol] ${d.name} (${d.kind}) — score: ${r.score.toFixed(3)}`,
        `File: ${d.file_path}:${d.line ?? '?'}`,
        `Signature: ${d.signature ?? ''}`,
        d.comment ? `Description: ${d.comment}` : '',
        d.parent ? `Parent: ${d.parent}` : '',
      ]
        .filter(Boolean)
        .join('\n');
    })
    .join('\n\n');
  const trailer = renderDegradedTrailer(diagnostics);
  return trailer ? `${body}\n\n${trailer}` : body;
}
export function renderGlobal(allResults: (HybridSearchResult & { projectName: string })[]) {
  return (
    allResults
      .map((r) => {
        const d = r.data;
        const pName = r.projectName;
        if (!('file_path' in d)) {
          return [
            `## [${pName}] [file] ${d.path} (score: ${r.score.toFixed(3)})`,
            `Language: ${d.language} | Lines: ${d.line_count} | Complexity: ${d.complexity}`,
            `Summary: ${d.summary ?? ''}`,
          ].join('\n');
        }
        return [
          `## [${pName}] [symbol] ${d.name} (${d.kind}) — score: ${r.score.toFixed(3)}`,
          `File: ${d.file_path}:${d.line ?? '?'}`,
          `Signature: ${d.signature ?? ''}`,
          d.comment ? `Description: ${d.comment}` : '',
        ]
          .filter(Boolean)
          .join('\n');
      })
      .join('\n\n') || 'No results found.'
  );
}
export function renderGrep(result: TextSearchResult, withGlob: boolean) {
  const fallbackNote = result.invalidPattern
    ? '[note: pattern was not valid regex, searched as literal string]\n'
    : '';
  if (!result.hits.length)
    return (
      fallbackNote +
      'No matches. [indexed: ' +
      result.indexed +
      (withGlob ? ', glob-matched: ' + result.matched : '') +
      ', disk-scanned: ' +
      result.scanned +
      ']'
    );
  const lines = result.hits.map((hit) => hit.file + ':' + hit.line + ': ' + hit.text).join('\n');
  const cap = result.capped ? '\n... [capped at ' + result.hits.length + ' results]' : '';
  const source =
    result.source === 'disk'
      ? '\n[note: results from disk fallback — some files may not be indexed yet, consider re-indexing]'
      : result.source === 'content'
        ? '\n[via content-index]'
        : '';
  return fallbackNote + lines + cap + source;
}
