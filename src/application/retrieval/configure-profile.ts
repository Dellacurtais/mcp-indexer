import type { Scope } from '../../domain/retrieval/profiles.js';
import type { GenerationPort } from '../ports/interfaces/semantic-index.js';
import { buildModelProfile } from './utils/build-model-profile.js';
export class ConfigureProfile {
  constructor(private readonly store: GenerationPort) {}
  configure(scope: Scope, mode: string, opts: Record<string, unknown>) {
    const profile = buildModelProfile(mode, opts);
    this.store.configure(scope, profile);
    return profile;
  }
}
