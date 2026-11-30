import type {
  ExploreRunDetail,
  ExploreRunSummary,
  ExploreStep,
} from '../../../../../domain/explorer/interfaces/run.js';

export type ExploreTrailEntry = ExploreStep;
export type ExploreRunRow = ExploreRunDetail;
export type ExploreRunListRow = ExploreRunSummary;

export interface InsertExploreRunData {
  projectId: number;
  task: string;
  model: string;
  status: string; // 'done' | 'error'
  stopReason: string;
  durationMs: number;
  toolCalls: number;
  inputTokens: number;
  outputTokens: number;
  cachedInputTokens: number;
  costUsd: number;
  trail: ExploreTrailEntry[];
  report: string;
}

export interface RawRow extends Omit<ExploreRunRow, 'trail'> {
  trail: string;
}
