import type { ProgressEvent } from '../../../domain/indexing/interfaces/progress-event.js';

export type IndexListener = (event: ProgressEvent) => void;

export interface IndexProcess {
  start(root: string, noEmbeddings: boolean, publish: IndexListener): void;
}

export interface IndexEvents {
  subscribe(listener: IndexListener): () => void;
}

export type StartIndexResult = { status: 'started'; runId: string } | { status: 'unknown' | 'busy' };

export interface ProjectIndexingActions {
  start(projectId: number, noEmbeddings?: boolean): StartIndexResult;
  events(projectId: number, runId: string): IndexEvents | undefined;
}
