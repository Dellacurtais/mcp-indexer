import type { ExploreRunDetail, ExploreRunSummary } from '../../routes/interfaces/explore.js';
import type { DashboardClient } from '../http/dashboard-client.js';
import type { DashboardPanel } from '../interfaces/dashboard-panel.js';
import type { ProjectsApi } from '../projects/projects-api.js';
import { fillProjectOptions } from '../projects/utils/project-options.js';
import { byId, errorMessage, node } from '../utils/dom.js';
import { EXPLORE_RUNS_API } from './constants/explorer.js';
import { runButton, runMetrics, runState, trailRow } from './utils/run-view.js';

export class ExplorerPanel implements DashboardPanel {
  private readonly projectsSelect = byId<HTMLSelectElement>('explore-project');
  private readonly list = byId('explore-runs');
  private readonly detail = byId('explore-detail');
  private projectRevision = 0;
  private listRevision = 0;
  private detailRevision = 0;

  constructor(
    private readonly http: DashboardClient,
    private readonly projects: ProjectsApi,
  ) {
    this.projectsSelect.addEventListener('change', () => void this.loadRuns());
    byId('btn-explore-refresh').addEventListener('click', () => void this.loadRuns());
    byId('btn-explore-close').addEventListener('click', () => this.closeDetail());
  }

  async activate(): Promise<void> {
    const revision = ++this.projectRevision;
    const projects = await this.projects.list();
    if (revision !== this.projectRevision) return;
    fillProjectOptions(this.projectsSelect, projects, 'id');
    await this.loadRuns();
  }

  showError(error: unknown): void {
    this.list.replaceChildren(node('p', 'error', 'Erro: ' + errorMessage(error)));
  }

  private closeDetail(): void {
    this.detailRevision++;
    this.detail.classList.add('hidden');
  }

  private async loadRuns(): Promise<void> {
    const revision = ++this.listRevision;
    this.closeDetail();
    const projectId = this.projectsSelect.value;
    if (!projectId) {
      this.list.replaceChildren(node('p', 'muted', 'Selecione um projeto.'));
      return;
    }
    this.list.replaceChildren(node('p', 'muted', 'Carregando…'));
    try {
      const { runs } = await this.http.get<{ runs: ExploreRunSummary[] }>(
        EXPLORE_RUNS_API + '?' + new URLSearchParams({ projectId }),
      );
      if (revision !== this.listRevision) return;
      this.list.replaceChildren(
        ...(runs.length
          ? runs.map((run) => {
              const button = runButton(run);
              button.addEventListener('click', () => void this.openDetail(run.id));
              return button;
            })
          : [
              node(
                'p',
                'muted',
                'Nenhuma execução registrada. Inicie uma investigação com agent_explore no editor.',
              ),
            ]),
      );
    } catch (error) {
      if (revision === this.listRevision) this.showError(error);
    }
  }

  private async openDetail(id: number): Promise<void> {
    const revision = ++this.detailRevision;
    try {
      const { run } = await this.http.get<{ run: ExploreRunDetail }>(EXPLORE_RUNS_API + '/' + id);
      if (revision !== this.detailRevision) return;
      byId('explore-detail-title').textContent = run.task;
      byId('explore-detail-meta').textContent = run.model + ' · ' + runState(run) + ' · ' + runMetrics(run);
      byId('explore-detail-trail').replaceChildren(
        ...(run.trail.length
          ? run.trail.map(trailRow)
          : [node('p', 'muted', 'Nenhuma chamada de ferramenta.')]),
      );
      byId('explore-detail-report').textContent = run.report || 'Nenhum relatório disponível.';
      this.detail.classList.remove('hidden');
      this.detail.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } catch (error) {
      if (revision === this.detailRevision) this.showError(error);
    }
  }
}
