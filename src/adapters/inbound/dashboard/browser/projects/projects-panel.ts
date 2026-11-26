import type { DashboardPanel } from '../interfaces/dashboard-panel.js';
import { bindAction, byId, errorMessage, node } from '../utils/dom.js';
import type { ProjectSummary } from '../../routes/interfaces/projects.js';
import { ProjectIndexMonitor } from './project-index-monitor.js';
import type { ProjectsApi } from './projects-api.js';
import { projectCoverage, projectSummary } from './utils/project-summary.js';

export class ProjectsPanel implements DashboardPanel {
  private readonly list = byId('projects-list');
  private readonly form = byId('add-project-form');
  private readonly path = byId<HTMLInputElement>('new-project-path');
  private readonly addError = byId('add-project-error');
  private readonly index: ProjectIndexMonitor;
  private revision = 0;

  constructor(private readonly projects: ProjectsApi) {
    this.index = new ProjectIndexMonitor(
      projects,
      () => void this.activate().catch((e) => this.showError(e)),
    );
    byId('btn-add-project').addEventListener('click', () => {
      this.form.classList.toggle('hidden');
      this.addError.classList.add('hidden');
      if (!this.form.classList.contains('hidden')) this.path.focus();
    });
    byId('btn-cancel-add').addEventListener('click', () => this.form.classList.add('hidden'));
    bindAction(
      byId('btn-confirm-add'),
      () => this.add(),
      (error) => {
        this.addError.textContent = errorMessage(error);
        this.addError.classList.remove('hidden');
      },
    );
  }

  async activate(): Promise<void> {
    const revision = ++this.revision;
    this.list.replaceChildren(node('p', 'muted', 'Carregando…'));
    try {
      const projects = await this.projects.list();
      if (revision !== this.revision) return;
      this.list.replaceChildren(
        ...(projects.length
          ? projects.map((project) => this.row(project))
          : [node('p', 'muted', 'Nenhum projeto indexado ainda. Clique em “Adicionar pasta”.')]),
      );
    } catch (error) {
      if (revision === this.revision) this.showError(error);
    }
  }

  showError(error: unknown): void {
    this.list.replaceChildren(node('p', 'error', 'Erro: ' + errorMessage(error)));
  }

  private async add(): Promise<void> {
    this.addError.classList.add('hidden');
    if (!this.path.value.trim()) return;
    await this.projects.register(this.path.value.trim());
    this.path.value = '';
    this.form.classList.add('hidden');
    await this.activate();
  }

  private row(project: ProjectSummary): HTMLElement {
    const row = node('div', 'project-row');
    row.dataset.id = String(project.id);
    const meta = node('div', 'meta');
    const stats = node('div', 'stats', projectSummary(project));
    meta.append(node('div', 'name', project.name), node('div', 'path', project.root_path), stats);
    const buttons = node('div', 'row');
    const status = node('button', 'ghost btn-status', 'status');
    const index = node('button', 'primary btn-index', 'Indexar');
    bindAction(
      status,
      async () => {
        stats.textContent = projectCoverage(await this.projects.status(project.id));
      },
      (error) => {
        stats.textContent = errorMessage(error);
      },
    );
    index.addEventListener('click', () => void this.index.open(project.id));
    buttons.append(status, index);
    row.append(meta, buttons);
    return row;
  }
}
