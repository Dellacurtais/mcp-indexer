import type { Collection, CollectionStatus, Hit } from './interfaces/docs-panel.js';
import { el, request, val } from './utils/docs-panel.js';

class DocumentationPanel {
  private readonly status = el<HTMLElement>('doc-status');
  private get route() {
    return '/' + encodeURIComponent(val('doc-collection'));
  }
  constructor() {
    this.on('doc-add', async () => {
      const name = val('doc-name');
      await request('/source', {
        name,
        source: val('doc-source'),
        depth: Number(val('doc-depth')),
        pages: Number(val('doc-pages')),
      });
      await this.load(name);
    });
    this.on('doc-link', async () => {
      await request(this.route + '/link', { project: val('doc-project') });
      this.message('Projeto vinculado.');
    });
    this.on('doc-unlink', async () => {
      await request(this.route + '/link', { project: val('doc-project'), enabled: false });
      this.message('Vínculo removido.');
    });
    this.on('doc-index', async () => {
      this.message('Indexação em andamento…');
      const result = await request<{ errors: string[] }>(this.route + '/index', {});
      await this.describe();
      this.message(result.errors.join('\n') || 'Indexação concluída.');
    });
    this.on('doc-find', async () => {
      const result = await request<{ hits: Hit[]; diagnostics: { degraded: string[] } }>(
        this.route + '/search',
        { query: val('doc-question') },
      );
      const list = el('doc-hits');
      list.replaceChildren();
      for (const hit of result.hits) {
        const button = document.createElement('button');
        button.className = 'ghost';
        button.textContent = hit.heading + ' · ' + hit.uri + (hit.page ? ' · p. ' + hit.page : '');
        const snippet = document.createElement('p');
        snippet.textContent = hit.snippet;
        button.onclick = () => {
          void this.preview(hit.id).catch((e) => this.message(e.message));
        };
        list.append(button, snippet);
      }
      this.message(result.diagnostics.degraded.join('\n') || result.hits.length + ' resultados.');
    });
    el('doc-collection').addEventListener(
      'change',
      () => void this.describe().catch((e) => this.message(e.message)),
    );
    window.addEventListener('hashchange', () => {
      if (location.hash === '#docs') void this.load().catch((e) => this.message(e.message));
    });
    if (location.hash === '#docs') void this.load().catch((e) => this.message(e.message));
  }
  private on(id: string, action: () => Promise<void>) {
    const button = el<HTMLButtonElement>(id);
    button.onclick = async () => {
      button.disabled = true;
      try {
        await action();
      } catch (e) {
        this.message((e as Error).message);
      } finally {
        button.disabled = false;
      }
    };
  }
  private message(text: string) {
    this.status.textContent = text;
  }
  private async load(selected = val('doc-collection')) {
    const items = await request<Collection[]>('');
    const select = el<HTMLSelectElement>('doc-collection');
    select.replaceChildren(...items.map((c) => new Option(c.name, c.name)));
    if (items.some((c) => c.name === selected)) select.value = selected;
    await this.describe();
  }
  private async describe() {
    if (!val('doc-collection')) {
      el('doc-coverage').textContent = 'Cadastre a primeira fonte para criar uma coleção.';
      return;
    }
    const r = await request<CollectionStatus>(this.route);
    el('doc-coverage').textContent = [
      r.passages + ' passagens · ' + (r.active?.expected ?? 0) + ' vetores · ' + r.profile.model,
      ...r.sources.map((s) => s.uri + (s.error ? ' — ' + s.error : '')),
    ].join('\n');
    el('doc-hits').replaceChildren();
    el('doc-preview').textContent = '';
  }
  private async preview(id: string) {
    let offset: number | null = 0;
    const pages: string[] = [];
    do {
      const r: { content: string; next_offset: number | null } = await request(
        this.route + '/read/' + encodeURIComponent(id) + '?offset=' + offset,
      );
      pages.push(r.content);
      offset = r.next_offset;
    } while (offset !== null);
    el('doc-preview').textContent = pages.join('');
  }
}

new DocumentationPanel();
