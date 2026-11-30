import type { ModelOption } from '../../../routes/interfaces/configuration.js';
import { node } from '../../utils/dom.js';

export function modelCard(model: ModelOption): HTMLButtonElement {
  const button = node('button', 'model-card');
  button.dataset.id = model.id;
  button.append(
    node('div', 'mc-label', model.label),
    node('div', 'mc-provider', model.provider + (model.supportsStream ? ' · stream' : '')),
    node(
      'div',
      'mc-price',
      '$' +
        model.price.inPerMTok.toFixed(3) +
        ' / $' +
        model.price.outPerMTok.toFixed(3) +
        ' por MTok (in/out)',
    ),
  );
  if (model.needsInference) button.append(node('div', 'mc-inf', 'perfil regional: ' + model.resolvedId));
  button.append(node('div', 'mc-price muted', 'id: ' + model.resolvedId));
  return button;
}
