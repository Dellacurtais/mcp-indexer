import type { InferenceProfileSummary } from '@aws-sdk/client-bedrock';
import type { BedrockGateway } from '../../../../application/ports/interfaces/provider-configuration.js';
import type { AwsCredentials, TokenUsage } from '../../../../domain/providers/interfaces/bedrock.js';
import type { ModelOption } from '../../../../domain/providers/interfaces/models.js';
import { BEDROCK_TEST_PROMPT, MODEL_CATALOG_TTL_MS } from './constants/catalog.js';
import { openBedrockRuntime } from './utils/runtime-client.js';
import { sendConverse } from './utils/send-converse.js';
import type { CachedBedrockCatalog } from './interfaces/model-catalog.js';
import { humanizeBedrockError } from './utils/bedrock-error.js';
import { credentialKey } from './utils/credential-key.js';
import { modelOptions } from './utils/model-options.js';

export class BedrockModelGateway implements BedrockGateway {
  private cache?: CachedBedrockCatalog;
  private revision = 0;

  invalidate(): void {
    this.revision++;
    this.cache = undefined;
  }

  async list(credentials: AwsCredentials, fresh = false): Promise<ModelOption[]> {
    const key = credentialKey(credentials);
    if (!fresh && this.cache?.key === key && this.cache.expiresAt > Date.now()) return this.cache.models;
    const revision = this.revision;
    const sdk = await import('@aws-sdk/client-bedrock');
    const client = new sdk.BedrockClient({
      region: credentials.region,
      credentials:
        credentials.accessKeyId && credentials.secretAccessKey
          ? {
              accessKeyId: credentials.accessKeyId,
              secretAccessKey: credentials.secretAccessKey,
              sessionToken: credentials.sessionToken,
            }
          : undefined,
    });
    try {
      const catalog = await client.send(new sdk.ListFoundationModelsCommand({ byOutputModality: 'TEXT' }));
      const profiles: InferenceProfileSummary[] = [];
      for await (const page of sdk.paginateListInferenceProfiles(
        { client, stopOnSameToken: true },
        { typeEquals: 'SYSTEM_DEFINED' },
      ))
        profiles.push(...(page.inferenceProfileSummaries ?? []));
      const models = modelOptions(catalog.modelSummaries ?? [], profiles, credentials.region);
      if (!fresh && this.revision === revision)
        this.cache = { key, models, expiresAt: Date.now() + MODEL_CATALOG_TTL_MS };
      return models;
    } catch (error) {
      throw new Error(humanizeBedrockError(error, '<model-list>'));
    } finally {
      client.destroy();
    }
  }

  async probe(credentials: AwsCredentials, modelId: string): Promise<TokenUsage> {
    const runtime = await openBedrockRuntime(credentials);
    try {
      const { usage } = await sendConverse(runtime, {
        modelId,
        messages: [{ role: 'user', content: BEDROCK_TEST_PROMPT }],
        maxTokens: 1,
        temperature: 0,
      });
      return { inputTokens: usage.inputTokens, outputTokens: usage.outputTokens };
    } finally {
      runtime.client.destroy();
    }
  }
}
