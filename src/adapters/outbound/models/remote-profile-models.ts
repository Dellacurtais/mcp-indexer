import type { SemanticProfile } from '../../../domain/retrieval/profiles.js';
import { OPENAI_BASE_URL } from '../../../domain/retrieval/constants/openai.js';
import { OPENAI_DIMENSION_MODEL_PREFIX, REMOTE_MODEL_TIMEOUT_MS } from './constants/remote-inference.js';
import type { EmbeddingResponse, RerankingResponse } from './interfaces/remote-inference.js';
import { CodeStudioOpenRouterConnection } from '../sqlite/codestudio-openrouter-connection.js';

export class RemoteProfileModels {
  constructor(private readonly codeStudio = new CodeStudioOpenRouterConnection()) {}

  private async request<T>(
    profile: SemanticProfile,
    endpoint: string,
    keyEnv: string | undefined,
    payload: object,
  ): Promise<T> {
    const token =
      profile.credentialSource === 'codestudio-openrouter'
        ? this.codeStudio.credentialFor(endpoint)
        : keyEnv && process.env[keyEnv];
    if (keyEnv && !token) throw Error('Missing credential variable ' + keyEnv);
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(REMOTE_MODEL_TIMEOUT_MS),
      redirect: 'error',
    });
    if (!response.ok) throw Error('Model provider returned HTTP ' + response.status);
    return response.json();
  }

  async embed(profile: SemanticProfile, inputs: string[], query: boolean): Promise<number[][]> {
    const response = await this.request<EmbeddingResponse>(profile, profile.endpoint!, profile.keyEnv, {
      model: profile.model,
      input: inputs,
      ...(profile.endpoint === OPENAI_BASE_URL + '/embeddings' &&
      profile.model.startsWith(OPENAI_DIMENSION_MODEL_PREFIX)
        ? { dimensions: profile.dimensions }
        : {}),
      ...(profile.protocol === 'input-type' ? { input_type: query ? 'query' : 'passage' } : {}),
    });
    if (!Array.isArray(response?.data) || response.data.length !== inputs.length)
      throw Error('Embedding response count differs from input count');
    const rows = response.data.sort((left, right) => left.index - right.index);
    return rows.map((row, index) => {
      if (row.index !== index) throw Error('Invalid embedding response index');
      if (
        !Array.isArray(row.embedding) ||
        row.embedding.length !== profile.dimensions ||
        !row.embedding.every(Number.isFinite)
      )
        throw Error('Invalid embedding dimensions or values');
      return row.embedding;
    });
  }

  async rerank(
    profile: SemanticProfile,
    query: string,
    candidates: { id: string; text: string }[],
  ): Promise<string[]> {
    const response = await this.request<RerankingResponse>(
      profile,
      profile.rerankEndpoint!,
      profile.rerankKeyEnv ?? profile.keyEnv,
      {
        model: profile.reranker,
        query,
        documents: candidates.map((candidate) => candidate.text),
        top_n: candidates.length,
      },
    );
    if (!Array.isArray(response?.results) || !response.results.length)
      throw Error('Missing reranking results');
    const indices = new Set<number>();
    return response.results.map(({ index }) => {
      if (!Number.isSafeInteger(index) || index < 0 || index >= candidates.length || indices.has(index))
        throw Error('Invalid reranking response index');
      indices.add(index);
      return candidates[index].id;
    });
  }
}
