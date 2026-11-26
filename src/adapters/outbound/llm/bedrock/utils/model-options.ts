import type { FoundationModelSummary, InferenceProfileSummary } from '@aws-sdk/client-bedrock';
import type { ModelOption } from '../../../../../domain/providers/interfaces/models.js';
import { resolveModelId } from '../../../../../domain/providers/utils/bedrock-model.js';
import { priceFor } from './model-pricing.js';

function label(id: string): string {
  return id
    .replace(/^[a-z]+\./, '')
    .split(/[.-]/)
    .map((word) => (word.length <= 3 ? word.toUpperCase() : word.charAt(0).toUpperCase() + word.slice(1)))
    .join(' ');
}

function providerRank(provider: string): number {
  if (/amazon/i.test(provider)) return 0;
  if (/meta|mistral|cohere/i.test(provider)) return 1;
  return /anthropic/i.test(provider) ? 3 : 2;
}

export function modelOptions(
  summaries: FoundationModelSummary[],
  profiles: InferenceProfileSummary[],
  region: string,
): ModelOption[] {
  const byModel = new Map<string, string>();
  for (const profile of profiles) {
    if (!profile.inferenceProfileId || (profile.status && profile.status !== 'ACTIVE')) continue;
    for (const model of profile.models ?? []) {
      const base = model.modelArn?.split('/').at(-1);
      if (base && (!byModel.has(base) || profile.inferenceProfileId === resolveModelId(base, region, true)))
        byModel.set(base, profile.inferenceProfileId);
    }
  }
  const options: ModelOption[] = [];
  for (const model of summaries) {
    if (!model.modelId || !model.outputModalities?.includes('TEXT')) continue;
    if (model.modelLifecycle?.status && model.modelLifecycle.status !== 'ACTIVE') continue;
    const profile = byModel.get(model.modelId);
    options.push({
      id: model.modelId,
      label: model.modelName || label(model.modelId),
      provider: model.providerName || 'Unknown',
      needsInference: !!profile,
      resolvedId: profile ?? model.modelId,
      supportsStream: !!model.responseStreamingSupported,
      price: priceFor(model.modelId),
    });
  }
  return options.sort((a, b) =>
    a.provider === b.provider
      ? a.price.inPerMTok - b.price.inPerMTok
      : providerRank(a.provider) - providerRank(b.provider),
  );
}
