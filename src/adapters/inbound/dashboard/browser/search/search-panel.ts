import type { SearchResponse } from '../../routes/interfaces/search.js';
import type { DashboardClient } from '../http/dashboard-client.js';
import type { DashboardPanel } from '../interfaces/dashboard-panel.js';
import type { ProjectsApi } from '../projects/projects-api.js';
import { fillProjectOptions } from '../projects/utils/project-options.js';
import { byId, errorMessage, node, valueOf } from '../utils/dom.js';
import { CODE_SEARCH_API, SEARCH_RESULT_LIMIT } from './constants/search.js';
import { searchRow } from './utils/search-row.js';

export class SearchPanel implements DashboardPanel {
  private readonly project = byId<HTMLSelectElement>('search-project');
  private readonly results = byId('search-results');
  private searchRevision = 0;
  private listRevision = 0;

  constructor(
    private readonly http: DashboardClient,
    private readonly projects: ProjectsApi,
  ) {
    byId('code-query-form').addEventListener('submit', (event) => {
      event.preventDefault();
      void this.search();
    });
    this.project.addEventListener('change', () => {
      this.searchRevision++;
      this.results.replaceChildren();
    });
  }

  async activate(): Promise<void> {
    const revision = ++this.listRevision;
    const projects = await this.projects.list();
    if (revision === this.listRevision) fillProjectOptions(this.project, projects, 'root_path');
  }

  showError(error: unknown): void {
    this.results.replaceChildren(node('p', 'error', 'Erro: ' + errorMessage(error)));
  }

  private async search(): Promise<void> {
    const revision = ++this.searchRevision;
    const query = valueOf('search-query');
    const rootPath = this.project.value;
    if (!query || !rootPath) {
      this.results.replaceChildren(node('p', 'muted', 'Selecione um projeto e digite a consulta.'));
      return;
    }
    this.results.replaceChildren(node('p', 'muted', 'buscando…'));
    try {
      const response = await this.http.post<SearchResponse>(CODE_SEARCH_API, {
        rootPath,
        query,
        mode: valueOf('search-mode'),
        type: valueOf('search-type'),
        limit: SEARCH_RESULT_LIMIT,
      });
      if (revision !== this.searchRevision) return;
      this.results.replaceChildren(
        ...(response.results.length
          ? response.results.map(searchRow)
          : [node('p', 'muted', response.error || 'nenhum resultado.')]),
      );
    } catch (error) {
      if (revision === this.searchRevision) this.showError(error);
    }
  }
}
