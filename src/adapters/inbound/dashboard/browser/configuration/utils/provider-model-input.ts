import type { ModelOption } from '../../../routes/interfaces/configuration.js';
import { byId } from '../../utils/dom.js';
import { PROVIDER_MODEL_PLACEHOLDERS } from '../constants/providers.js';

export function fillModelInput(
  input: HTMLInputElement,
  provider: string,
  models: ModelOption[],
  selected: string,
): void {
  const list = byId<HTMLDataListElement>(input.id + '-list');
  list.replaceChildren(...models.map(({ id, label }) => new Option(label, id)));
  input.value = selected;
  input.placeholder = PROVIDER_MODEL_PLACEHOLDERS[provider] ?? 'Modelo padrão do provedor';
  input.closest('.field')?.classList.remove('hidden');
}

export function hideModelInput(input: HTMLInputElement): void {
  input.closest('.field')?.classList.add('hidden');
}
