import type { CollectionStatus, DocHit } from '../../../routes/interfaces/documentation.js';
import { node } from '../../utils/dom.js';

export function emptyCollection(): HTMLElement {
  const state = node('div', 'empty-library');
  const illustration = node('div', 'paper-stack');
  illustration.setAttribute('aria-hidden', 'true');
  illustration.append(node('i'), node('i'), node('i'));
  state.append(
    illustration,
    node('h3', '', 'Nenhuma coleção ainda'),
    node('p', '', 'Cadastre a primeira fonte para reunir os documentos da coleção.'),
  );
  return state;
}

export function collectionCoverage(status: CollectionStatus): DocumentFragment {
  const content = document.createDocumentFragment();
  const stats = node('dl', 'coverage-metrics');
  for (const [label, value] of [
    ['Fontes', status.sources.length],
    ['Passagens', status.passages],
    ['Vetores', status.active?.expected ?? 0],
  ] as const) {
    const metric = node('div');
    metric.append(node('dt', '', label), node('dd', '', value.toLocaleString('pt-BR')));
    stats.append(metric);
  }
  const list = node('ul', 'source-list');
  for (const source of status.sources) {
    const item = node('li', '', source.uri);
    if (source.error) item.append(node('p', 'error', source.error));
    list.append(item);
  }
  const model = status.active?.profile.model ?? status.profile.model;
  content.append(stats, node('p', 'model-line', 'Modelo · ' + model), list);
  return content;
}

export function passageButton(hit: DocHit): HTMLButtonElement {
  const button = node('button', 'doc-result');
  button.type = 'button';
  button.setAttribute('aria-pressed', 'false');
  button.append(
    node('strong', '', hit.heading || hit.title),
    node('small', '', hit.uri + (hit.page ? ' · pág. ' + hit.page : '')),
    node('span', '', hit.snippet),
  );
  return button;
}
