import type { ProgressEvent } from '../../domain/indexing/interfaces/progress-event.js';
import type { IndexEvents, IndexListener } from '../ports/interfaces/project-indexing.js';
import { INDEX_EVENT_LIMIT } from './constants/runs.js';

export class ProjectIndexRun implements IndexEvents {
  private readonly history: ProgressEvent[] = [];
  private readonly listeners = new Set<IndexListener>();
  completed = false;

  constructor(readonly projectId: number) {}

  publish(event: ProgressEvent): void {
    if (this.completed) return;
    this.completed = event.type === 'done';
    this.history.push(event);
    if (this.history.length > INDEX_EVENT_LIMIT) this.history.shift();
    for (const listener of this.listeners) listener(event);
    if (this.completed) this.listeners.clear();
  }

  subscribe(listener: IndexListener): () => void {
    for (const event of this.history) listener(event);
    if (!this.completed) this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }
}
