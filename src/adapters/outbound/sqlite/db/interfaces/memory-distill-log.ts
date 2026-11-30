export type DistillTrigger = 'compaction' | 'manual_clear' | 'idle' | 'agent' | 'promotion' | 'consolidation';

export type DistillStatus = 'ok' | 'empty' | 'error' | 'skipped';

export interface MemoryDistillLogEntry {
  sessionId?: number | null;
  trigger: DistillTrigger | string;
  status: DistillStatus | string;
  created?: number;
  merged?: number;
  skipped?: number;
  error?: string | null;
}

export interface MemoryDistillLogRow {
  id: number;
  project_id: number;
  session_id: number | null;
  trigger: string;
  status: string;
  created: number;
  merged: number;
  skipped: number;
  error: string | null;
  created_at: string;
}
