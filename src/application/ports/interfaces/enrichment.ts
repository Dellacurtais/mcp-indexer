import type { AnalysisProvider } from './analysis-provider.js';
export interface EnrichOpts {
  limit?: number;
  budget?: number;
  model?: string;
  kind?: string;
  inference?: boolean;
  dryRun?: boolean;
  synthesize?: boolean;
  minLines?: number;
}
export interface EnrichTarget {
  path: string;
  language: string;
  content_hash: string;
  line_count: number;
  indegree: number;
}
export interface EnrichmentCost {
  provider: string;
  model: string;
  inputTokens: number;
  outputTokens: number;
  costUsd: number;
}
export interface EnrichmentStore {
  count(): number;
  targets(limit: number): EnrichTarget[];
  file(
    target: EnrichTarget,
    data: { summary: string; concepts: string[]; layer: string },
    cost: EnrichmentCost,
  ): void;
  summary(text: string, cost: EnrichmentCost): void;
}
export interface EnrichmentWorkspace {
  name: string;
  root: string;
  store: EnrichmentStore;
  provider(options: EnrichOpts): AnalysisProvider | null;
  read(path: string): string;
  estimate(options: EnrichOpts): { model: string; price: { inPerMTok: number; outPerMTok: number } };
  defaultBudget: number;
  close(): Promise<void>;
}
export type EnrichEvent =
  | { type: 'unindexed'; root: string }
  | { type: 'empty' | 'unconfigured' | 'finished' }
  | { type: 'estimate'; model: string; targets: EnrichTarget[]; cost: number }
  | { type: 'started'; model: string; total: number; budget: number }
  | { type: 'budget'; budget: number; done: number; total: number }
  | { type: 'progress'; done: number; total: number; spent: number }
  | { type: 'skipped'; path: string; message: string }
  | { type: 'completed'; done: number; spent: number }
  | { type: 'synthesis'; text: string }
  | { type: 'synthesis-error'; message: string };
export interface EnrichActions {
  execute(root: string, options: EnrichOpts, emit: (event: EnrichEvent) => void): Promise<void>;
}
