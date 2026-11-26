import type { SearchResponse } from '../../domain/code/interfaces/search-result.js';
import { InvalidProjectInput } from '../../domain/projects/invalid-project-input.js';
import type {
  ProjectSearchActions,
  ProjectSearchInput,
  WithProjectSearch,
} from '../ports/interfaces/project-search.js';
import type { ProjectDirectories, ProjectRepository } from '../ports/interfaces/projects.js';
import { DEFAULT_PROJECT_SEARCH_LIMIT, MAX_PROJECT_SEARCH_LIMIT } from './constants/project-search.js';
import { codeSearchLimit } from './utils/search-options.js';

export class SearchProject implements ProjectSearchActions {
  constructor(
    private readonly projects: Pick<ProjectRepository, 'find'>,
    private readonly directories: ProjectDirectories,
    private readonly withSearch: WithProjectSearch,
    private readonly maxLimit = MAX_PROJECT_SEARCH_LIMIT,
  ) {}

  async search(input: ProjectSearchInput): Promise<SearchResponse> {
    const query = input.query;
    if (!query?.trim()) throw new InvalidProjectInput('query required');
    const path =
      input.rootPath || (input.projectId !== undefined && this.projects.find(input.projectId)?.root_path);
    if (!path) throw new InvalidProjectInput('projectId or rootPath required');
    const limit = codeSearchLimit(input.limit, DEFAULT_PROJECT_SEARCH_LIMIT, this.maxLimit);
    const { root } = this.directories.resolve(path);
    return this.withSearch(root, async (session) => {
      if (!session.fileCount) return { error: 'project not indexed yet', results: [] };
      const rows = await session.search(query, {
        mode: input.mode ?? 'auto',
        type: input.type ?? 'all',
        limit,
        ...(input.languages !== undefined && { languages: input.languages }),
        ...(input.excludeLanguages !== undefined && { excludeLanguages: input.excludeLanguages }),
      });
      return {
        results: rows.map(({ data, score }) =>
          'file_path' in data ? { type: 'symbol', score, data } : { type: 'file', score, data },
        ),
        project: session.name,
      };
    });
  }
}
