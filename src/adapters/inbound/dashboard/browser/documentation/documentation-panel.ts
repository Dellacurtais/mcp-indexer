import type {
  Collection,
  DocHit,
  DocSearchResult,
  CollectionStatus,
  PassagePage,
} from '../../routes/interfaces/documentation.js';
import type { DashboardClient } from '../http/dashboard-client.js';
import type { DashboardPanel } from '../interfaces/dashboard-panel.js';
import { bindAction, byId, errorMessage, feedback, valueOf } from '../utils/dom.js';
import { bindForm } from '../utils/form.js';
import { ProfileEditor } from '../retrieval/profile-editor.js';
import { SourceForm } from './source-form.js';
import { collectionCoverage, emptyCollection, passageButton } from './utils/collection-view.js';
import { DOCUMENTATION_API } from './constants/documentation.js';

export class DocumentationPanel implements DashboardPanel {
  private readonly select = byId<HTMLSelectElement>('doc-collection');
  private readonly status = byId('doc-status');
  private readonly hits = byId('doc-hits');
  private readonly content = byId('doc-preview');
  private readonly profile = new ProfileEditor(byId('doc-profile-fields'));
  private listRevision = 0;
  private selection = 0;
  private previewRevision = 0;

  constructor(private readonly http: DashboardClient) {
    new SourceForm(
      async (registration) => {
        await this.http.post(DOCUMENTATION_API + '/source', registration);
        await this.list(registration.name);
        feedback(this.status, 'Fonte cadastrada.', 'success');
      },
      (error) => this.showError(error),
    );
    this.on('doc-link', () => this.link(true));
    this.on('doc-unlink', () => this.link(false));
    this.on('doc-index', () => this.index());
    bindForm(
      byId('doc-query-form'),
      byId('doc-find'),
      () => this.search(),
      (error) => this.showError(error),
    );
    this.select.addEventListener('change', () => {
      this.listRevision++;
      void this.describe().catch((error) => this.showError(error));
    });
  }

  activate(): Promise<void> {
    return this.list(this.select.value);
  }

  showError(error: unknown): void {
    feedback(this.status, errorMessage(error), 'error');
  }

  private on(id: string, action: () => Promise<void>): void {
    bindAction(byId(id), action, (error) => this.showError(error));
  }

  private get collectionUrl(): string {
    if (!this.select.value) throw new Error('Selecione uma coleção.');
    return DOCUMENTATION_API + '/' + encodeURIComponent(this.select.value);
  }

  private async list(selected: string): Promise<void> {
    const revision = ++this.listRevision;
    const items = await this.http.get<Collection[]>(DOCUMENTATION_API);
    if (revision !== this.listRevision) return;
    byId('collection-count').textContent = String(items.length);
    byId('collection-names').replaceChildren(...items.map(({ name }) => new Option(name, name)));
    this.select.replaceChildren(...items.map(({ name }) => new Option(name, name)));
    if (items.some(({ name }) => name === selected)) this.select.value = selected;
    await this.describe();
  }

  private async describe(): Promise<boolean> {
    const selection = ++this.selection;
    this.previewRevision++;
    this.profile.clear();
    this.hits.replaceChildren();
    this.content.textContent = '';
    feedback(this.status, '');
    byId('doc-reading').classList.add('hidden');
    for (const id of ['collection-picker', 'doc-actions', 'doc-query-panel'])
      byId(id).classList.toggle('hidden', !this.select.value);
    const coverage = byId('doc-coverage');
    if (!this.select.value) {
      coverage.replaceChildren(emptyCollection());
      return false;
    }
    coverage.textContent = 'Carregando…';
    const url = this.collectionUrl;
    const result = await this.http.get<CollectionStatus>(url).catch((error) => {
      if (selection === this.selection) this.showError(error);
      return undefined;
    });
    if (!result || selection !== this.selection) return false;
    coverage.replaceChildren(collectionCoverage(result));
    this.profile.show({ status: result, save: (values) => this.http.post(url + '/profile', values) });
    return true;
  }

  private async link(enabled: boolean): Promise<void> {
    const selection = this.selection;
    const project = valueOf('doc-project');
    if (!project) throw Error('Informe a pasta do projeto.');
    await this.http.post(this.collectionUrl + '/link', { project, enabled });
    if (selection === this.selection)
      feedback(this.status, enabled ? 'Projeto vinculado.' : 'Vínculo removido.');
  }

  private async index(): Promise<void> {
    const selection = this.selection;
    feedback(this.status, 'Indexação em andamento…');
    const result = await this.http.post<{ errors: string[] }>(this.collectionUrl + '/index', {});
    if (selection === this.selection && (await this.describe()))
      feedback(
        this.status,
        result.errors.join('\n') || 'Indexação concluída.',
        result.errors.length ? 'error' : 'success',
      );
  }

  private async search(): Promise<void> {
    const selection = this.selection;
    const result = await this.http.post<DocSearchResult>(this.collectionUrl + '/search', {
      query: valueOf('doc-question'),
      mode: valueOf('doc-search-mode'),
    });
    if (selection !== this.selection) return;
    this.previewRevision++;
    this.content.textContent = '';
    this.hits.replaceChildren();
    byId('doc-reading').classList.add('hidden');
    for (const hit of result.hits) {
      const button = passageButton(hit);
      button.addEventListener('click', () => {
        for (const candidate of this.hits.querySelectorAll('button'))
          candidate.setAttribute('aria-pressed', String(candidate === button));
        void this.preview(hit).catch((error) => this.showError(error));
      });
      this.hits.append(button);
    }
    feedback(this.status, result.diagnostics.degraded.join('\n') || result.hits.length + ' resultados.');
  }

  private async preview(hit: DocHit): Promise<void> {
    const revision = ++this.previewRevision;
    const url = this.collectionUrl + '/read/' + encodeURIComponent(hit.id);
    const pages: string[] = [];
    let offset: number | null = 0;
    do {
      const page: PassagePage = await this.http.get(url + '?offset=' + offset);
      if (revision !== this.previewRevision) return;
      pages.push(page.content);
      offset = page.next_offset;
    } while (offset !== null);
    this.content.textContent = pages.join('');
    byId('doc-reading').classList.remove('hidden');
    byId('doc-preview-title').textContent = hit.heading || hit.title;
  }
}
