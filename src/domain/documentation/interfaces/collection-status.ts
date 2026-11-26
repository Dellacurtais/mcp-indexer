import type { Generation, SemanticProfile } from '../../retrieval/profiles.js';
import type { Collection, Passage, Source } from './model.js';

export interface CollectionStatus {
  collection: Collection;
  sources: Source[];
  passages: number;
  active?: Generation;
  profile: SemanticProfile;
}

export interface CollectionLink {
  project: string;
  linked: boolean;
}

export interface CollectionIndexResult {
  collection: string;
  passages: number;
  generation?: number;
  embedded: number;
  errors: string[];
}

export interface PassagePage extends Passage {
  next_offset: number | null;
  neighbors: { id: string; heading: string; uri: string; snippet: string }[];
}
