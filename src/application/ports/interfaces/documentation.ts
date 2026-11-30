import type {
  Collection,
  DocScope,
  Page,
  Passage,
  Source,
} from '../../../domain/documentation/interfaces/model.js';
export interface SourceReader {
  read(source: Source, signal?: AbortSignal): Promise<Page[]>;
}
export interface DocumentRepository {
  add(name: string, kind: Source['kind'], uri: string, depth: number, pages: number): Source;
  collections(scope?: DocScope): Collection[];
  sources(id: number): Source[];
  sourceStart(id: number): number;
  failed(id: number, ticket: number, reason: string): void;
  reconcile(source: Source, ticket: number, passages: Passage[]): void;
  passages(collectionId: number): Passage[];
  outline(
    collection: number,
    source: number,
    limit: number,
    offset: number,
  ): Pick<Passage, 'id' | 'heading' | 'uri' | 'page' | 'anchor'>[];
  find(id: string, allowed: number[]): Passage | undefined;
  neighbors(passage: Passage, radius: number): Passage[];
  lexical(collectionId: number, query: string, limit: number): string[];
}
