import type { LLMSymbol } from '../../../../../domain/code/interfaces/index.js';

export interface UpsertFileData {
  path: string;
  language: string;
  size: number;
  lineCount: number;
  contentHash: string;
  summary: string;
  concepts: string[];
  dependencies: string[];
  internalDeps: string[];
  externalDeps: string[];
  notes: string[];
  complexity: string;
  layer?: string;
  isEntryPoint?: boolean;
  isTest?: boolean;
  isGenerated?: boolean;
  /** Mapper tier persisted by migration 071. Optional for backwards compat. */
  indexTier?: 'core' | 'support' | 'on_demand';
  mapperReason?: string;
  /**
   * fs.stat mtime in ms (migration 137) — drives the stat-first scanner.
   * Omitted/null keeps the stored value (COALESCE) so callers without a
   * fresh stat (force re-scan) don't regress it to NULL.
   */
  mtimeMs?: number | null;
}

export interface FileScanMeta {
  path: string;
  content_hash: string;
  mtime_ms: number | null;
  size: number;
}

export interface FileSnapshotData {
  runId: number;
  projectId: number;
  filePath: string;
  contentHash: string;
  summary: string;
  concepts: string[];
  symbols: LLMSymbol[];
}
