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
