import type { RunStatus } from '../../../../../domain/code/interfaces/index.js';

export interface FinishRunData {
  status: RunStatus;
  totalFiles: number;
  indexedFiles: number;
  skippedFiles: number;
  errorCount: number;
  inputTokens: number;
  outputTokens: number;
  embeddingTokens: number;
  estimatedCostUsd: number;
  /** JSON `{scan_ms, analyze_ms, embed_ms, sweep_ms}` (migration 138). */
  phaseTimingsJson?: string;
  peakRssMb?: number;
}
