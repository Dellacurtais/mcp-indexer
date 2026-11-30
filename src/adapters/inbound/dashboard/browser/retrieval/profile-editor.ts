import { byId, errorMessage, feedback } from '../utils/dom.js';
import { bindForm } from '../utils/form.js';
import { REMOTE_EMBEDDINGS } from './constants/profile-editor.js';
import type { ProfileEditorTarget } from './interfaces/profile-editor.js';
import { field, profileMode } from './utils/profile-editor.js';

export class ProfileEditor {
  constructor(private readonly host: HTMLElement) {}

  clear(): void {
    this.host.replaceChildren();
  }

  show({ status, save }: ProfileEditorTarget): void {
    const form = byId<HTMLTemplateElement>('profile-editor-template').content.firstElementChild!.cloneNode(
      true,
    ) as HTMLFormElement;
    const mode = field<HTMLSelectElement>(form, 'profile');
    const submit = form.querySelector<HTMLButtonElement>('button[type=submit]')!;
    const output = form.querySelector<HTMLElement>('[data-profile-status]')!;
    const customHelp = form.querySelector<HTMLElement>('[data-profile-custom]')!;
    const remote = form.querySelector<HTMLFieldSetElement>('[data-profile-remote]')!;
    const router = form.querySelector<HTMLFieldSetElement>('[data-profile-router]')!;
    const active = form.querySelector<HTMLElement>('[data-profile-active]')!;
    active.textContent = status.active
      ? 'Em uso na busca · ' + status.active.profile.model
      : 'Nenhum índice vetorial publicado.';
    const current = status.profile;
    mode.value = profileMode(current);
    if (mode.value !== 'custom') mode.querySelector('option[value=custom]')?.remove();
    const model = field(form, 'model'),
      dimensions = field(form, 'dimensions'),
      revision = field(form, 'revision');
    const reranker = field(form, 'reranker'),
      protocol = field(form, 'protocol');
    const codeStudio = field<HTMLInputElement>(form, 'codeStudio');

    const render = () => {
      const useRemote = mode.value === 'openrouter' || mode.value === 'openai';
      remote.classList.toggle('hidden', !useRemote);
      remote.disabled = !useRemote;
      router.classList.toggle('hidden', mode.value !== 'openrouter');
      router.disabled = mode.value !== 'openrouter';
      customHelp.classList.toggle('hidden', mode.value !== 'custom');
      submit.disabled = mode.value === 'custom';
    };
    mode.addEventListener('change', () => {
      if (mode.value === 'openai' || mode.value === 'openrouter') {
        const defaults = REMOTE_EMBEDDINGS[mode.value];
        model.value = defaults.model;
        dimensions.value = String(defaults.dimensions);
        revision.value = defaults.revision;
        protocol.value = defaults.protocol;
        reranker.value = '';
        codeStudio.checked = false;
      }
      feedback(output, '');
      render();
    });
    model.value = current.model;
    dimensions.value = String(current.dimensions);
    revision.value = current.revision;
    protocol.value = current.protocol;
    reranker.value = current.reranker ?? '';
    codeStudio.checked = current.credentialSource === 'codestudio-openrouter';
    render();
    bindForm(
      form,
      submit,
      async () => {
        const values: Record<string, unknown> = { profile: mode.value };
        if (!remote.disabled)
          Object.assign(values, {
            model: model.value.trim(),
            dimensions: Number(dimensions.value),
            revision: revision.value.trim(),
            protocol: router.disabled ? 'plain' : protocol.value,
          });
        if (!router.disabled)
          Object.assign(values, { reranker: reranker.value.trim(), useCodestudio: codeStudio.checked });
        await save(values);
        feedback(output, 'Perfil salvo. Acione a indexação para publicar a nova geração.', 'success');
      },
      (error) => feedback(output, errorMessage(error), 'error'),
    );
    this.host.replaceChildren(form);
  }
}
