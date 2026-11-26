import type DatabaseConstructor from 'better-sqlite3';

export type DB = InstanceType<typeof DatabaseConstructor>;

export type HistoryKind = 'save' | 'external' | 'pre-delete' | 'pre-agent' | 'manual';

export interface HistoryRevisionRow {
  id: number;
  project_id: number;
  path: string;
  content_hash: string | null;
  size: number;
  kind: HistoryKind;
  label: string | null;
  existed_before: number;
  oversized: number;
  created_at: string;
}

export interface RecordRevisionInput {
  projectId: number;
  path: string;
  /** null ⇒ o arquivo não existia (existed_before=0; restore = delete). */
  content: string | null;
  kind: HistoryKind;
  label?: string | null;
  /** binário/grande — caller pré-computou; conteúdo não é guardado. */
  oversized?: boolean;
  /** Tamanho real (bytes) — usado p/ oversized, onde `content` é null mas o arquivo existe. */
  size?: number;
}

export interface PruneOpts {
  maxPerFile: number;
  maxAgeDays: number;
}
