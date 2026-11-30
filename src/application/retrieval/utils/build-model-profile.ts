import { e5Profile, graniteProfile, type SemanticProfile } from '../../../domain/retrieval/profiles.js';
import { modelEndpoint } from '../../../domain/retrieval/utils/model-endpoint.js';
import { OPENROUTER_BASE_URL, OPENROUTER_KEY_ENV } from '../../../domain/retrieval/constants/openrouter.js';
import { OPENAI_KEY_ENV } from '../../../domain/providers/constants/api-providers.js';
import { OPENAI_BASE_URL } from '../../../domain/retrieval/constants/openai.js';
import { CREDENTIAL_VARIABLE, MAX_VECTOR_DIMENSIONS } from '../constants/model-profile.js';

function credentialVariable(value: unknown): string {
  if (typeof value !== 'string' || !CREDENTIAL_VARIABLE.test(value))
    throw Error('Invalid credential variable');
  return value;
}

function embeddingProfile(mode: string, opts: Record<string, unknown>, base?: string): SemanticProfile {
  if (mode === 'e5') return { ...e5Profile };
  if (mode === 'granite') return { ...graniteProfile };
  if (mode !== 'remote' && mode !== 'openrouter' && mode !== 'openai')
    throw Error('Select e5, granite, remote, openrouter or openai');
  if (!opts.model || !opts.revision || !opts.dimensions || (!opts.endpoint && !base))
    throw Error('Remote profiles require model, revision, dimensions and an endpoint or base URL');
  const dimensions = Number(opts.dimensions);
  if (!Number.isSafeInteger(dimensions) || dimensions < 1 || dimensions > MAX_VECTOR_DIMENSIONS)
    throw Error('Invalid embedding dimensions');
  const protocol = opts.protocol ?? 'plain';
  if (protocol !== 'plain' && protocol !== 'e5' && protocol !== 'input-type')
    throw Error('Remote embedding protocol must be plain, e5 or input-type');
  return {
    provider: 'remote',
    model: String(opts.model),
    revision: String(opts.revision),
    dimensions,
    protocol,
    endpoint: opts.endpoint ? modelEndpoint(opts.endpoint) : base + '/embeddings',
  };
}

export function buildModelProfile(mode: string, opts: Record<string, unknown>): SemanticProfile {
  if ((mode === 'openrouter' || mode === 'openai') && (opts.baseUrl || opts.endpoint || opts.rerankEndpoint))
    throw Error('Use the remote profile to configure custom endpoint URLs');
  if (mode === 'openai' && (opts.reranker || (opts.protocol && opts.protocol !== 'plain')))
    throw Error('OpenAI embeddings use plain text. Use a remote profile for a separate reranker.');
  if (
    opts.useCodestudio &&
    (mode !== 'openrouter' || opts.useCodestudio !== true || opts.keyEnv || opts.rerankKeyEnv)
  )
    throw Error('Use the CodeStudio connection with the openrouter profile and without credential variables');
  const base =
    mode === 'openrouter'
      ? OPENROUTER_BASE_URL
      : mode === 'openai'
        ? OPENAI_BASE_URL
        : opts.baseUrl
          ? modelEndpoint(opts.baseUrl).replace(/\/+$/, '')
          : undefined;
  const profile = embeddingProfile(mode, opts, base);
  if (opts.useCodestudio) profile.credentialSource = 'codestudio-openrouter';
  else if (opts.keyEnv) profile.keyEnv = credentialVariable(opts.keyEnv);
  else if (mode === 'openrouter') profile.keyEnv = OPENROUTER_KEY_ENV;
  else if (mode === 'openai') profile.keyEnv = OPENAI_KEY_ENV;
  if (opts.reranker) profile.reranker = String(opts.reranker);
  if (opts.rerankEndpoint) profile.rerankEndpoint = modelEndpoint(opts.rerankEndpoint);
  else if (profile.reranker && base) profile.rerankEndpoint = base + '/rerank';
  if (opts.rerankKeyEnv) {
    if (!profile.reranker || !profile.rerankEndpoint)
      throw Error('A rerank credential requires a remote reranker');
    profile.rerankKeyEnv = credentialVariable(opts.rerankKeyEnv);
  }
  return profile;
}
