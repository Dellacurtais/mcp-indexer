export interface AnalysisItem {
  path: string;
  language: string;
  content: string;
}

export interface AnalysisResult {
  summary: string;
  concepts: string[];
  layer: string; // validated against FileLayer; 'unknown' when the model is unsure
  inputTokens: number;
  outputTokens: number;
}

export interface ProjectSynthesis {
  text: string;
  inputTokens: number;
  outputTokens: number;
}

export interface AnalysisProvider {
  readonly name: string;
  readonly model: string;
  analyze(item: AnalysisItem): Promise<AnalysisResult>;
  synthesize(
    projectName: string,
    files: Array<{ path: string; summary: string; layer: string }>,
  ): Promise<ProjectSynthesis>;
  /** Rough USD per million tokens — used for budget gating and cost logging. */
  price(): { inPerMTok: number; outPerMTok: number };
}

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
