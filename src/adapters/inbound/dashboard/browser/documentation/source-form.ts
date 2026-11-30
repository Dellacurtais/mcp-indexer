import { byId, valueOf } from '../utils/dom.js';
import { bindForm } from '../utils/form.js';
import { SOURCE_FORM_FIELDS, WEB_SOURCE_PREFIX } from './constants/documentation.js';
import type { SourceRegistration } from './interfaces/source-registration.js';

export class SourceForm {
  private readonly source = byId<HTMLInputElement>('doc-source');
  private readonly web = byId<HTMLInputElement>('source-web');
  private readonly depth = byId<HTMLInputElement>('doc-depth');
  private readonly pages = byId<HTMLInputElement>('doc-pages');

  constructor(add: (source: SourceRegistration) => Promise<void>, error: (reason: unknown) => void) {
    const form = byId<HTMLFormElement>('doc-source-form');
    form.addEventListener('change', (event) => {
      if (event.target instanceof HTMLInputElement && event.target.name === 'kind') this.update();
    });
    this.source.addEventListener('input', () => {
      if (!this.web.checked && WEB_SOURCE_PREFIX.test(this.source.value.trim())) {
        this.web.checked = true;
        this.update();
      }
    });
    byId('focus-source').addEventListener('click', () => byId('doc-name').focus());
    this.update();
    bindForm(
      form,
      byId('doc-add'),
      async () => {
        const name = valueOf('doc-name'),
          source = this.source.value.trim();
        if (!name || !source) throw Error('Informe o nome da coleção e a fonte.');
        await add({ name, source, depth: Number(this.depth.value), pages: Number(this.pages.value) });
        if (this.source.value.trim() === source) this.source.value = '';
      },
      error,
    );
  }

  private update(): void {
    const fields = this.web.checked ? SOURCE_FORM_FIELDS.web : SOURCE_FORM_FIELDS.local;
    this.source.type = this.web.checked ? 'url' : 'text';
    this.source.placeholder = fields.placeholder;
    byId('doc-source-label').textContent = fields.label;
    byId('source-hint').textContent = fields.hint;
    byId('web-options').classList.toggle('hidden', !this.web.checked);
    this.depth.disabled = this.pages.disabled = !this.web.checked;
  }
}
