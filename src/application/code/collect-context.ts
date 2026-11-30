import { codeSearchLimit } from './utils/search-options.js';
import type { Project } from '../../domain/code/interfaces/index.js';
import type {
  ContextActions,
  ContextPack,
  DiscoveryRepository,
  DocumentSearch,
} from '../ports/interfaces/code-discovery.js';
import type { CodeSearchEngine } from '../ports/interfaces/project-search.js';
import {
  CONTEXT_LIMIT,
  MAX_CONTEXT_HITS,
  MAX_CONTEXT_PASSAGES,
  MAX_CONTEXT_FILES,
  MAX_FILE_SYMBOLS,
} from './constants/context.js';

export class CollectContext implements ContextActions {
  constructor(
    private readonly search: CodeSearchEngine,
    private readonly documents: DocumentSearch,
    private readonly symbols: Pick<DiscoveryRepository, 'getSymbolsByFile'>,
  ) {}
  async collect(
    project: Project,
    query: string,
    sources: unknown = ['code'],
    requestedLimit = CONTEXT_LIMIT,
  ) {
    if (!Array.isArray(sources) || !sources.length || sources.some((s) => s !== 'docs' && s !== 'code'))
      throw Error('Invalid context sources');
    const limit = codeSearchLimit(requestedLimit, CONTEXT_LIMIT, MAX_CONTEXT_HITS);
    const pack: ContextPack = { skeletons: [] };
    if (sources.includes('docs'))
      pack.docs = (
        await this.documents.search({ projectId: project.id }, query, {
          limit: Math.min(limit, MAX_CONTEXT_PASSAGES),
        })
      ).hits;
    if (!sources.includes('code')) return pack;
    pack.code = await this.search.search(project.id, project.name, query, {
      mode: 'auto',
      type: 'all',
      limit,
    });
    const files = new Set<string>();
    for (const hit of pack.code) {
      const file = 'file_path' in hit.data ? hit.data.file_path : hit.data.path;
      if (file) files.add(file);
      if (files.size === MAX_CONTEXT_FILES) break;
    }
    pack.skeletons = Array.from(files, (path) => ({
      path,
      symbols: this.symbols.getSymbolsByFile(project.id, path).slice(0, MAX_FILE_SYMBOLS),
    }));
    return pack;
  }
}
