import {
  e5Profile,
  graniteProfile,
  type Scope,
  type SemanticProfile,
} from '../../domain/retrieval/profiles.js';
import { modelEndpoint } from '../../domain/retrieval/utils/model-endpoint.js';
import { bounded } from '../../domain/retrieval/utils/text.js';
import type { GenerationPort } from '../ports/interfaces/semantic-index.js';
export class ConfigureProfile {
  constructor(private readonly store: GenerationPort) {}
  configure(scope: Scope, mode: string, opts: Record<string, unknown>) {
    let profile: SemanticProfile;
    if (mode === 'e5' || mode === 'granite') profile = { ...(mode === 'e5' ? e5Profile : graniteProfile) };
    else if (mode === 'remote') {
      if (!opts.model || !opts.revision || !opts.dimensions || !opts.endpoint)
        throw Error('Remote profiles require model, revision, dimensions and endpoint');
      profile = {
        provider: 'remote',
        model: String(opts.model),
        revision: String(opts.revision),
        dimensions: bounded(opts.dimensions, 384, 8192),
        protocol: opts.protocol === 'e5' ? 'e5' : 'plain',
        endpoint: modelEndpoint(opts.endpoint),
      };
    } else throw Error('Select e5, granite or remote');
    if (opts.keyEnv) {
      if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(String(opts.keyEnv))) throw Error('Invalid credential variable');
      profile.keyEnv = String(opts.keyEnv);
    }
    if (opts.reranker) profile.reranker = String(opts.reranker);
    if (opts.rerankEndpoint) profile.rerankEndpoint = modelEndpoint(opts.rerankEndpoint);
    this.store.configure(scope, profile);
    return profile;
  }
}
