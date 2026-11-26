import type {
  Collection,
  DocScope,
  DocSearchResult,
  Source,
} from '../../../domain/documentation/interfaces/model.js';
import type {
  CollectionIndexResult,
  CollectionLink,
  CollectionStatus,
  PassagePage,
} from '../../../domain/documentation/interfaces/collection-status.js';
import type { Scope, SearchMode, SemanticProfile } from '../../../domain/retrieval/profiles.js';
import type { DocumentRepository } from './documentation.js';
import type { ProjectActions } from './projects.js';
import type { GenerationPort } from './semantic-index.js';

export interface CollectionSearchOptions {
  mode?: SearchMode;
  limit?: number;
}
export interface CollectionActions {
  list(): Promise<Collection[]>;
  status(name: string): Promise<CollectionStatus>;
  add(name: string, source: string, depth?: number, pages?: number): Promise<Source>;
  link(name: string, path: string, enabled?: boolean): Promise<CollectionLink>;
  configure(name: string, profile: string, options: Record<string, unknown>): Promise<SemanticProfile>;
  index(name: string, embeddings?: boolean): Promise<CollectionIndexResult>;
  search(name: string, query: string, options: CollectionSearchOptions): Promise<DocSearchResult>;
  read(name: string, id: string, offset?: number): Promise<PassagePage>;
}

export interface CollectionWorkspace {
  documents: Pick<DocumentRepository, 'collections' | 'sources'> & {
    require(name: string): Collection;
    count(collectionId: number): number;
    link(collectionId: number, projectId: number, enabled: boolean): void;
  };
  generations: Pick<GenerationPort, 'active' | 'profile'>;
  projects: Pick<ProjectActions, 'register'>;
  transaction<T>(work: () => T): T;
  add(name: string, source: string, depth?: number, pages?: number): Source;
  configure(scope: Scope, profile: string, options: Record<string, unknown>): SemanticProfile;
  ingest: { execute(collection: Collection, embeddings?: boolean): Promise<CollectionIndexResult> };
  query: {
    search(scope: DocScope, query: string, options: CollectionSearchOptions): Promise<DocSearchResult>;
    read(scope: DocScope, id: string, offset?: number): PassagePage;
  };
}

export type WithCollections = <T>(work: (workspace: CollectionWorkspace) => T | Promise<T>) => Promise<T>;
