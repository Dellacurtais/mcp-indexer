import { MASKED_SETTING } from '../../domain/configuration/constants/settings.js';
import type {
  AwsCredentials,
  BedrockTestInput,
  BedrockTestResult,
} from '../../domain/providers/interfaces/bedrock.js';
import type { ModelCatalog, ModelOption } from '../../domain/providers/interfaces/models.js';
import { resolveModelId } from '../../domain/providers/utils/bedrock-model.js';
import type {
  BedrockDiagnostics,
  BedrockGateway,
  SettingsRepository,
} from '../ports/interfaces/provider-configuration.js';
import { BEDROCK_DISCOVERY_HINT } from './constants/bedrock.js';
import { errorMessage } from './utils/error-message.js';

export class InspectBedrock implements BedrockDiagnostics {
  constructor(
    private readonly settings: SettingsRepository,
    private readonly gateway: BedrockGateway,
    private readonly defaultRegion: string,
  ) {}

  async models(): Promise<ModelCatalog> {
    const credentials = this.credentials({});
    try {
      return { models: await this.gateway.list(credentials), region: credentials.region };
    } catch (error) {
      return { models: [], error: errorMessage(error), hint: BEDROCK_DISCOVERY_HINT };
    }
  }

  async test(input: BedrockTestInput): Promise<BedrockTestResult> {
    const credentials = this.credentials(input);
    let models: ModelOption[];
    try {
      models = await this.gateway.list(credentials, true);
    } catch (error) {
      return { ok: false, stage: 'list-models', error: errorMessage(error) };
    }
    const modelsFound = models.length;
    if (!input.model) return { ok: true, stage: 'list-models', modelsFound };
    const profile = models.find(
      (model) =>
        model.needsInference &&
        (model.resolvedId === input.model || (input.inference && model.id === input.model)),
    );
    const modelId = profile?.resolvedId ?? resolveModelId(input.model, credentials.region, !!input.inference);
    try {
      const usage = await this.gateway.probe(credentials, modelId);
      return { ok: true, stage: 'converse', modelId, modelsFound, ...usage };
    } catch (error) {
      return { ok: false, stage: 'converse', modelId, modelsFound, error: errorMessage(error) };
    }
  }

  private credentials(input: BedrockTestInput): AwsCredentials {
    const { values } = this.settings.read();
    return {
      region: input.region || values.AWS_REGION || this.defaultRegion,
      accessKeyId: input.accessKeyId || values.AWS_ACCESS_KEY_ID,
      secretAccessKey:
        input.secretAccessKey && input.secretAccessKey !== MASKED_SETTING
          ? input.secretAccessKey
          : values.AWS_SECRET_ACCESS_KEY,
      sessionToken:
        input.sessionToken && input.sessionToken !== MASKED_SETTING
          ? input.sessionToken
          : values.AWS_SESSION_TOKEN,
    };
  }
}
