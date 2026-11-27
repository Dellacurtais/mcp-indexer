import type { DashboardPanel } from '../interfaces/dashboard-panel.js';
import { bindForm } from '../utils/form.js';
import { bindAction, byId, errorMessage, node } from '../utils/dom.js';
import type { ProjectSummary } from '../../routes/interfaces/projects.js';
import { ProjectProfilePanel } from './project-profile-panel.js';
import { ProjectIndexMonitor } from './project-index-monitor.js';
import type { ProjectsApi } from './projects-api.js';
import { projectCoverage, projectSummary } from './utils/project-summary.js';

export class ProjectsPanel implements DashboardPanel {
  private readonly list = byId('projects-list');
  private readonly form = byId('add-project-form');
  private readonly path = byId<HTMLInputElement>('new-project-path');
  private readonly addError = byId('add-project-error');
  private readonly index: ProjectIndexMonitor;
  private readonly profiles: ProjectProfilePanel;
  private revision = 0;

  constructor(private readonly projects: ProjectsApi) {
    this.profiles = new ProjectProfilePanel(projects);
    this.index = new ProjectIndexMonitor(
      projects,
      () => void this.activate().catch((e) => this.showError(e)),
    );
    const toggle = byId('btn-add-project');
    toggle.addEventListener('click', () => {
      this.form.classList.toggle('hidden');
      toggle.setAttribute('aria-expanded', String(!this.form.classList.contains('hidden')));
      this.addError.classList.add('hidden');
      if (!this.form.classList.contains('hidden')) this.path.focus();
    });
    byId('btn-cancel-add').addEventListener('click', () => {
      this.form.classList.add('hidden');
      toggle.setAttribute('aria-expanded', 'false');
      toggle.focus();
    });
    bindForm(
      byId('add-project-form'),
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
      byId('project-count').textContent = projects.length.toLocaleString('pt-BR');
      byId('project-files').textContent = projects
        .reduce((sum, project) => sum + project.file_count, 0)
        .toLocaleString('pt-BR');
      byId('project-symbols').textContent = projects
        .reduce((sum, project) => sum + project.symbol_count, 0)
        .toLocaleString('pt-BR');
      this.list.replaceChildren(
        ...(projects.length ? projects.map((project) => this.row(project)) : [this.emptyProjects()]),
      );
    } catch (error) {
      if (revision === this.revision) this.showError(error);
    }
  }

  private emptyProjects(): HTMLElement {
    const state = node('div', 'empty-library');
    const icon = node('span', 'project-placeholder');
    icon.append(node('span', 'icon i-folder'));
    icon.setAttribute('aria-hidden', 'true');
    state.append(
      icon,
      node('h3', '', 'Nenhum repositório cadastrado'),
      node('p', '', 'Adicione uma pasta para começar a indexar arquivos e símbolos.'),
    );
    return state;
  }

  showError(error: unknown): void {
    for (const id of ['project-count', 'project-files', 'project-symbols']) byId(id).textContent = '—';
    this.list.replaceChildren(node('p', 'error', 'Erro: ' + errorMessage(error)));
  }

  private async add(): Promise<void> {
    this.addError.classList.add('hidden');
    if (!this.path.value.trim()) throw Error('Informe a pasta do projeto.');
    await this.projects.register(this.path.value.trim());
    this.path.value = '';
    this.form.classList.add('hidden');
    byId('btn-add-project').setAttribute('aria-expanded', 'false');
    await this.activate();
  }

  private row(project: ProjectSummary): HTMLElement {
    const row = node('div', 'project-row');
    row.dataset.id = String(project.id);
    const meta = node('div', 'meta');
    const stats = node('div', 'stats', projectSummary(project));
    meta.append(node('div', 'name', project.name), node('div', 'path', project.root_path), stats);
    const buttons = node('div', 'row');
    const status = node('button', 'ghost btn-status', 'Ver cobertura');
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
    const profile = node('button', 'ghost btn-profile', 'Perfil de busca');
    profile.addEventListener('click', () => void this.profiles.show(project));
    buttons.append(status, profile, index);
    const icon = node('span', 'project-icon');
    icon.setAttribute('aria-hidden', 'true');
    icon.append(node('span', 'icon i-folder'));
    row.append(icon, meta, buttons);
    return row;
  }
}
