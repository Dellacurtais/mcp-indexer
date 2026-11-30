import type {
  Generation,
  IndexItem,
  Neighbor,
  Scope,
  SemanticProfile,
  VectorKind,
} from '../../../domain/retrieval/profiles.js';

export interface ModelPort {
  embed(profile: SemanticProfile, texts: string[], query: boolean): Promise<number[][]>;
  rerank(
    profile: SemanticProfile,
    query: string,
    candidates: { id: string; text: string }[],
  ): Promise<string[]>;
}
export interface GenerationPort {
  profile(scope: Scope): SemanticProfile;
  configure(scope: Scope, profile: SemanticProfile): void;
  active(scope: Scope): Generation | undefined;
  revision(scope: Scope): number;
  advance(scope: Scope): number;
  begin(scope: Scope, profile: SemanticProfile, manifest: string, expected: number, revision: number): number;
  copyUnchanged(generation: number, previous: number, items: IndexItem[]): Set<string>;
  write(generation: number, items: IndexItem[], vectors: number[][], dimensions: number): void;
  publish(scope: Scope, id: number): void;
  discard(id: number): void;
  nearest(id: number, vector: number[], kinds: VectorKind[], limit: number): Neighbor[];
}
