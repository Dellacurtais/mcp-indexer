import type { DocScope, DocSearchResult } from '../../../domain/documentation/interfaces/model.js';
import type { PassagePage } from '../../../domain/documentation/interfaces/collection-status.js';
import type { SearchMode } from '../../../domain/retrieval/profiles.js';
export interface DocumentReader {
  search(
    scope: DocScope,
    query: string,
    options: { collection?: string; mode?: SearchMode; limit?: number },
  ): Promise<DocSearchResult>;
  read(scope: DocScope, id: string, offset?: number, limit?: number, neighbors?: number): PassagePage;
  outline(
    scope: DocScope,
    options: { collection?: string; source_id?: number; offset?: number; limit?: number },
  ): { items: unknown[]; next_offset: number | null };
}
export interface DocumentSession {
  query: DocumentReader;
  close(): Promise<void>;
}
