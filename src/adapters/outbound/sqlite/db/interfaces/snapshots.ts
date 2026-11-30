import type {
  ContextSnapshot,
  SnapshotCategory,
  SnapshotScope,
} from '../../../../../domain/code/interfaces/index.js';

export interface CreateSnapshotData {
  title: string;
  category: SnapshotCategory;
  content: string;
  tags?: string[];
  createdBy?: string;
  /** Memory provenance (migration 114). Defaults to 'manual'. */
  source?: string;
  /** 0..1 salience (migration 114). Defaults to 0.5. */
  importance?: number;
  /** Memory scope (migration 145). Defaults to 'project'. */
  scope?: SnapshotScope;
}

export type UpdateSnapshotData = Partial<Pick<ContextSnapshot, 'title' | 'category' | 'content'>> & {
  tags?: string[];
  updatedBy?: string;
  /** 0..1 retrieval salience (migration 114) — the Memory tab "pin" boost.
   *  Does NOT invalidate the embedding (content unchanged). */
  importance?: number;
};

export interface MemoryIndexEntry {
  id: number;
  title: string;
  category: string;
  importance: number;
  /** First ~200 chars of the body — fed to the task-preflight analyzer. */
  excerpt?: string;
}
