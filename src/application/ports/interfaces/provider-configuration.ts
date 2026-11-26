import type { ConfigurationSnapshot } from '../../../domain/configuration/interfaces/settings.js';
import type {
  AwsCredentials,
  BedrockTestInput,
  BedrockTestResult,
  TokenUsage,
} from '../../../domain/providers/interfaces/bedrock.js';
import type { ModelCatalog, ModelOption } from '../../../domain/providers/interfaces/models.js';

export interface SettingsRepository {
  read(): ConfigurationSnapshot;
  update(changes: Record<string, string>): Promise<ConfigurationSnapshot>;
}

export interface SettingsActions {
  read(): ConfigurationSnapshot;
  save(updates: Record<string, string>): Promise<ConfigurationSnapshot>;
}

export interface BedrockDiagnostics {
  models(): Promise<ModelCatalog>;
  test(input: BedrockTestInput): Promise<BedrockTestResult>;
}

export interface BedrockGateway {
  list(credentials: AwsCredentials, fresh?: boolean): Promise<ModelOption[]>;
  probe(credentials: AwsCredentials, modelId: string): Promise<TokenUsage>;
  invalidate(): void;
}
