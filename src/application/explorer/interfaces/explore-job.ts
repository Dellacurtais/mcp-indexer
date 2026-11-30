export interface ExploreJob {
  id: string;
  task: string;
  model: string;
  status: 'running' | 'done' | 'error';
  startedAt: number;
  finishedAt?: number;
  toolCalls: number;
  lastTool?: string;
  report?: string;
  error?: string;
  spentUsd: number;
  stopReason?: string;
  done: Promise<void>;
}
