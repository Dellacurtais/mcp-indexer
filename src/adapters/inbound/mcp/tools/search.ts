import { defineTool, type McpTool } from '../tool.js';
import {
  SEARCH_TOOL,
  SEARCH_GLOBAL_TOOL,
  SEARCH_CONCEPTS_TOOL,
  SEARCH_BY_KIND_TOOL,
  GREP_CODE_TOOL,
} from './constants/search-tools.js';
import { withProject } from './utils/project-tool.js';
import { renderSearch, renderGlobal, renderGrep } from './utils/search-output.js';
import { renderZeroResultDiagnostics } from './search-diagnostics.js';
import type { SearchType, SearchMode } from '../../../../domain/code/interfaces/index.js';

const search = defineTool({
  ...SEARCH_TOOL,
  handler: withProject(async (args, { search }, project) => {
    const mode = (args.mode as SearchMode) ?? 'auto';
    const { results, diagnostics, coverage } = await search.search(project, args.query as string, {
      mode,
      type: args.type as SearchType,
      limit: args.limit as number,
      languages: args.languages as string[],
      excludeLanguages: args.exclude_languages as string[],
    });
    return results.length
      ? renderSearch(results, diagnostics)
      : renderZeroResultDiagnostics(mode, diagnostics, coverage);
  }),
});

const search_global = defineTool({
  ...SEARCH_GLOBAL_TOOL,
  handler: async (args, { search }) =>
    renderGlobal(await search.global(args.query as string, args.limit as number)),
});

const search_concepts = defineTool({
  ...SEARCH_CONCEPTS_TOOL,
  handler: withProject((args, { search }, project) => {
    const files = search.concepts(project.id, args.concept as string);
    return (
      files.map((f) => `- **${f.path}** (${f.language}, ${f.line_count} lines) — ${f.summary}`).join('\n') ||
      'No files found.'
    );
  }),
});

const search_by_kind = defineTool({
  ...SEARCH_BY_KIND_TOOL,
  handler: withProject((args, { search }, project) => {
    const kind = args.kind as string;
    const symbols = search.byKind(project.id, kind, args.limit as number);
    if (symbols.length === 0) {
      return `No symbols found with kind "${kind}". Common kinds: function, class, interface, type, enum, method, property, variable, constant.`;
    }
    return symbols
      .map((s) => `${s.kind} ${s.name} — ${s.file_path}:${s.line ?? '?'} | ${s.signature}`)
      .join('\n');
  }),
});

const grep_code = defineTool({
  ...GREP_CODE_TOOL,
  handler: withProject(async (args, { grep }, project) =>
    renderGrep(
      await grep.search(project, {
        pattern: args.pattern as string,
        literal: args.literal === true,
        caseSensitive: !!args.case_sensitive,
        language: args.language as string,
        layer: args.layer as string,
        glob: args.glob as string,
        limit: args.max_results as number,
      }),
      !!args.glob,
    ),
  ),
});
export const searchTools: McpTool[] = [search, search_global, search_concepts, search_by_kind, grep_code];
