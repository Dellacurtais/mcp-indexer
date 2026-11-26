import type { FileLayer } from '../../../../../domain/code/interfaces/index.js';

export const VALID_LAYERS = new Set<FileLayer>([
  'presentation',
  'business',
  'data',
  'infrastructure',
  'config',
  'test',
  'unknown',
]);

/** Recognized source-code extensions → the "everything else is business" catch-all. */
export const SRC_EXT =
  /\.(c|cc|cpp|cxx|h|hpp|cs|java|kt|kts|swift|rb|php|py|go|rs|scala|dart|ts|tsx|js|jsx|mjs|cjs|m|mm|ex|exs|clj)$/;

export const LAYER_ORDER: FileLayer[] = [
  'presentation',
  'business',
  'data',
  'infrastructure',
  'config',
  'test',
  'unknown',
];
