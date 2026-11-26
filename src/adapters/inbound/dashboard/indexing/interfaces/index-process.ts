import type { ProgressEvent } from './progress-event.js';

export type IndexListener = (event: ProgressEvent) => void;

export interface IndexProcess {
  start(root: string, noEmbeddings: boolean, publish: IndexListener): void;
}
