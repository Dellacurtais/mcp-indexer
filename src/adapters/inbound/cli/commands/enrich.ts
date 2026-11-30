import type { EnrichActions, EnrichOpts } from '../../../../application/ports/interfaces/enrichment.js';
import { printEnrichment } from './utils/enrichment-output.js';
export function runEnrich(actions: EnrichActions, root: string, options: EnrichOpts) {
  return actions.execute(root, options, printEnrichment);
}
