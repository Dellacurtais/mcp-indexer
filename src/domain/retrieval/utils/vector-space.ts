import type { SemanticProfile } from '../interfaces/types.js';

/** Identifies the numerical embedding space independently from query-time reranking. */
export function vectorSpace(profile: SemanticProfile): string {
  return JSON.stringify([
    profile.provider,
    profile.model,
    profile.revision,
    profile.dimensions,
    profile.protocol,
    profile.endpoint,
  ]);
}
