export type {
  AnalysisItem,
  AnalysisResult,
  ProjectSynthesis,
  AnalysisProvider,
} from '../../../../../application/ports/interfaces/analysis-provider.js';
// ─── Bedrock (Converse) ─────────────────────────────────────────

export interface ConverseClient {
  send: (cmd: unknown) => Promise<{
    output?: { message?: { content?: Array<{ text?: string }> } };
    usage?: { inputTokens?: number; outputTokens?: number };
  }>;
}

export interface BedrockSdk {
  BedrockRuntimeClient: new (cfg: unknown) => ConverseClient;
  ConverseCommand: new (input: unknown) => unknown;
}
