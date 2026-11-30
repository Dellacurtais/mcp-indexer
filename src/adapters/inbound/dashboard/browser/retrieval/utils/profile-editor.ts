import type { SemanticProfile } from '../../../routes/interfaces/profile.js';
import { OPENROUTER_RERANK_URL, REMOTE_EMBEDDINGS } from '../constants/profile-editor.js';

export function profileMode(profile: SemanticProfile): string {
  if (profile.provider === 'local' && !profile.reranker)
    return profile.protocol === 'granite' ? 'granite' : 'e5';
  if (
    profile.endpoint === REMOTE_EMBEDDINGS.openai.endpoint &&
    profile.keyEnv === REMOTE_EMBEDDINGS.openai.key &&
    !profile.reranker
  )
    return 'openai';
  if (
    profile.endpoint === REMOTE_EMBEDDINGS.openrouter.endpoint &&
    (profile.keyEnv === REMOTE_EMBEDDINGS.openrouter.key ||
      profile.credentialSource === 'codestudio-openrouter') &&
    (!profile.rerankEndpoint || profile.rerankEndpoint === OPENROUTER_RERANK_URL) &&
    !profile.rerankKeyEnv
  )
    return 'openrouter';
  return 'custom';
}

export function field<T extends HTMLInputElement | HTMLSelectElement>(
  form: HTMLFormElement,
  name: string,
): T {
  return form.elements.namedItem(name) as T;
}
