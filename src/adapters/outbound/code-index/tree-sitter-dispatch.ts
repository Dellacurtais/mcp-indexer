import type { TreeSitterDispatch } from './interfaces/tree-sitter-dispatch.js';
import { TreeSitterExtractor } from './tree-sitter/index.js';

/** Kept for API compatibility with call sites that reset a (now absent) fallback. */
export function resetTreeSitterDispatchFallback(): void {
  /* no worker pool to reset — in-process extraction only */
}

export function buildTreeSitterDispatch(): TreeSitterDispatch {
  const extractor = new TreeSitterExtractor();
  return {
    extract: (filePath, content) => extractor.extract(filePath, content),
    dispose: () => extractor.dispose(),
  };
}
export type { TreeSitterDispatch } from './interfaces/tree-sitter-dispatch.js';
