import type { SearchHit } from '../../../routes/interfaces/search.js';
import { node } from '../../utils/dom.js';

export function searchRow(hit: SearchHit): HTMLElement {
  const row = node('div', 'result-row');
  if (hit.score > 0) row.append(node('span', 'score', '[' + hit.score.toFixed(2) + ']'), ' ');
  if (hit.type === 'file') {
    row.append(
      node('span', 'kind', '[file] ' + (hit.data.language ?? '')),
      node('div', 'path', hit.data.path),
    );
  } else {
    const location = hit.data.file_path + ':' + (hit.data.line ?? '?');
    row.append(
      node('span', 'kind', '[' + hit.data.kind + '] ' + hit.data.name),
      node('div', 'path', location),
    );
  }
  return row;
}
