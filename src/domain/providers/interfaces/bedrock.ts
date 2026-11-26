export interface AwsCredentials {
  region: string;
  accessKeyId?: string;
  secretAccessKey?: string;
  sessionToken?: string;
}

export interface BedrockTestInput extends Partial<AwsCredentials> {
  model?: string;
  inference?: boolean;
}

export interface TokenUsage {
  inputTokens: number;
  outputTokens: number;
}

export type BedrockTestResult =
  | { ok: true; stage: 'list-models'; modelsFound: number; modelId?: never }
  | { ok: false; stage: 'list-models'; error: string }
  | ({ ok: true; stage: 'converse'; modelId: string; modelsFound: number } & TokenUsage)
  | { ok: false; stage: 'converse'; modelId: string; modelsFound: number; error: string };
