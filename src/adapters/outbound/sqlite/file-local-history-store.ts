import type {
  DB,
  HistoryRevisionRow,
  PruneOpts,
  RecordRevisionInput,
} from './interfaces/file-local-history-store.js';
import { hashContent } from './utils/file-local-history-store.js';

export class FileLocalHistoryStore {
  constructor(private readonly db: DB) {}

  /** Insere blob (refcounted) + revisão numa tx. Retorna null em dedup. */
  recordRevision(input: RecordRevisionInput): HistoryRevisionRow | null {
    const { projectId, path, content, kind } = input;
    const oversized = input.oversized ? 1 : 0;
    // Oversized = o arquivo EXISTE mas não cabe → existed_before=1; content=null sem
    // oversized = tombstone "não existia" → existed_before=0.
    const existedBefore = oversized ? 1 : content == null ? 0 : 1;
    const hash = content != null && !oversized ? hashContent(content) : null;
    const size = input.size ?? (content != null ? Buffer.byteLength(content, 'utf8') : 0);

    if (hash) {
      const last = this.db
        .prepare(
          `SELECT content_hash FROM file_local_history WHERE project_id=? AND path=? ORDER BY created_at DESC, id DESC LIMIT 1`,
        )
        .get(projectId, path) as { content_hash: string | null } | undefined;
      if (last && last.content_hash === hash) return null; // sem mudança desde a última revisão
    }

    const id = this.db.transaction(() => {
      if (hash && content != null) {
        this.db
          .prepare(
            `INSERT INTO file_history_blobs (hash, content, size, refcount) VALUES (?, ?, ?, 1)
             ON CONFLICT(hash) DO UPDATE SET refcount = refcount + 1`,
          )
          .run(hash, content, size);
      }
      const res = this.db
        .prepare(
          `INSERT INTO file_local_history (project_id, path, content_hash, size, kind, label, existed_before, oversized)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .run(projectId, path, hash, size, kind, input.label ?? null, existedBefore, oversized);
      return Number(res.lastInsertRowid);
    })();

    return this.getRevision(id);
  }

  listRevisions(projectId: number, path: string, limit = 100): HistoryRevisionRow[] {
    return this.db
      .prepare(
        `SELECT * FROM file_local_history WHERE project_id=? AND path=? ORDER BY created_at DESC, id DESC LIMIT ?`,
      )
      .all(projectId, path, limit) as HistoryRevisionRow[];
  }

  getRevision(id: number): HistoryRevisionRow | null {
    return (
      (this.db.prepare(`SELECT * FROM file_local_history WHERE id=?`).get(id) as
        | HistoryRevisionRow
        | undefined) ?? null
    );
  }

  /** Conteúdo da revisão (join no blob). null para oversized/inexistente. */
  getRevisionContent(id: number): string | null {
    const row = this.getRevision(id);
    if (!row?.content_hash) return null;
    const blob = this.db
      .prepare(`SELECT content FROM file_history_blobs WHERE hash=?`)
      .get(row.content_hash) as { content: string } | undefined;
    return blob?.content ?? null;
  }

  labelRevision(id: number, label: string): void {
    this.db.prepare(`UPDATE file_local_history SET label=? WHERE id=?`).run(label, id);
  }

  /** Decrementa refcount das linhas removidas e dropa blobs órfãos. */
  private deleteRows(rows: Array<{ id: number; content_hash: string | null }>): void {
    if (rows.length === 0) return;
    const delRev = this.db.prepare(`DELETE FROM file_local_history WHERE id=?`);
    const decr = this.db.prepare(`UPDATE file_history_blobs SET refcount = refcount - 1 WHERE hash=?`);
    for (const r of rows) {
      delRev.run(r.id);
      if (r.content_hash) decr.run(r.content_hash);
    }
    this.db.prepare(`DELETE FROM file_history_blobs WHERE refcount <= 0`).run();
  }

  /** GC por arquivo: cap (oldest-first) + idade. Linhas rotuladas/`manual` ficam. */
  pruneForFile(projectId: number, path: string, opts: PruneOpts): number {
    return this.db.transaction(() => {
      const prunable = `kind != 'manual' AND label IS NULL`;
      const aged = this.db
        .prepare(
          `SELECT id, content_hash FROM file_local_history
            WHERE project_id=? AND path=? AND ${prunable} AND created_at < datetime('now', ?)`,
        )
        .all(projectId, path, `-${opts.maxAgeDays} days`) as Array<{
        id: number;
        content_hash: string | null;
      }>;
      const overCap = this.db
        .prepare(
          `SELECT id, content_hash FROM file_local_history
            WHERE project_id=? AND path=? AND ${prunable}
            ORDER BY created_at DESC, id DESC LIMIT -1 OFFSET ?`,
        )
        .all(projectId, path, opts.maxPerFile) as Array<{ id: number; content_hash: string | null }>;
      const byId = new Map<number, string | null>();
      for (const r of [...aged, ...overCap]) byId.set(r.id, r.content_hash);
      const rows = [...byId].map(([id, content_hash]) => ({ id, content_hash }));
      this.deleteRows(rows);
      return rows.length;
    })();
  }

  /** Teardown de projeto — remove tudo do projeto + blobs órfãos. */
  pruneForProject(projectId: number): void {
    this.db.transaction(() => {
      const rows = this.db
        .prepare(`SELECT id, content_hash FROM file_local_history WHERE project_id=?`)
        .all(projectId) as Array<{ id: number; content_hash: string | null }>;
      this.deleteRows(rows);
    })();
  }
}
export type {
  HistoryKind,
  HistoryRevisionRow,
  PruneOpts,
  RecordRevisionInput,
} from './interfaces/file-local-history-store.js';
