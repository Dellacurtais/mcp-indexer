import type { ModelProbe, ModelProbeResult } from '../ports/interfaces/model-probe.js';
import type { ModelPort } from '../ports/interfaces/semantic-index.js';
import type { SemanticProfile } from '../../domain/retrieval/profiles.js';
import { PROBE_EXPECTED_ID, PROBE_PASSAGES, PROBE_QUERY } from './constants/model-probe.js';
import { buildModelProfile } from './utils/build-model-profile.js';

export class ProbeModelProfile implements ModelProbe {
  constructor(private readonly models: ModelPort) {}

  private async probeEmbeddings(profile: SemanticProfile) {
    const passages = await this.models.embed(
      profile,
      PROBE_PASSAGES.map((passage) => passage.text),
      false,
    );
    const queries = await this.models.embed(profile, [PROBE_QUERY], true);
    if (
      passages.length !== PROBE_PASSAGES.length ||
      queries.length !== 1 ||
      [...passages, ...queries].some(
        (vector) => vector.length !== profile.dimensions || !vector.every(Number.isFinite),
      )
    )
      throw Error('Model probe received an invalid embedding');
    const [query] = queries;
    const distances = passages.map((vector) =>
      vector.reduce((sum, value, i) => sum + (value - query[i]) ** 2, 0),
    );
    const nearest = PROBE_PASSAGES[distances.indexOf(Math.min(...distances))].id;
    return { model: profile.model, dimensions: profile.dimensions, passages: passages.length, nearest };
  }

  async execute(name: string, options: Record<string, unknown>): Promise<ModelProbeResult> {
    const profile = buildModelProfile(name, options);
    const result: ModelProbeResult = { expected: PROBE_EXPECTED_ID, errors: [] };
    try {
      result.embedding = await this.probeEmbeddings(profile);
    } catch (error) {
      result.errors.push(
        'Embedding ' + profile.model + ': ' + (error instanceof Error ? error.message : String(error)),
      );
    }
    if (profile.reranker) {
      try {
        const order = await this.models.rerank(profile, PROBE_QUERY, PROBE_PASSAGES);
        result.reranking = { model: profile.reranker, order };
      } catch (error) {
        result.errors.push(
          'Reranking ' + profile.reranker + ': ' + (error instanceof Error ? error.message : String(error)),
        );
      }
    }
    return result;
  }
}
