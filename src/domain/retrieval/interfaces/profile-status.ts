import type { Generation, SemanticProfile } from './types.js';

export interface ProfileStatus {
  profile: SemanticProfile;
  active?: Generation;
}
