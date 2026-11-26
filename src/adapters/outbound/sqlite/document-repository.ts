import type { Database } from 'better-sqlite3';
import type { DocumentRepository } from '../../../application/ports/interfaces/documentation.js';
import type {
  Collection,
  DocScope,
  Passage,
  Source,
} from '../../../domain/documentation/interfaces/model.js';
import { ftsQuery } from '../../../domain/retrieval/utils/text.js';

export class SqliteDocumentRepository implements DocumentRepository {
  constructor(private readonly db: Database) {}
  collections(scope?: DocScope): Collection[] {
    if (!scope) return this.db.prepare('SELECT * FROM rag_collections ORDER BY name').all() as Collection[];
    if ('collection' in scope)
      return this.db
        .prepare('SELECT * FROM rag_collections WHERE name=?')
        .all(scope.collection) as Collection[];
    return this.db
      .prepare(
        'SELECT c.* FROM rag_collections c JOIN rag_links l ON l.collection_id=c.id WHERE l.project_id=? ORDER BY c.name',
      )
      .all(scope.projectId) as Collection[];
  }
  require(name: string): Collection {
    const c = this.collections({ collection: name })[0];
    if (!c) throw Error('Unknown collection: ' + name);
    return c;
  }
  add(name: string, kind: Source['kind'], uri: string, depth: number, pages: number): Source {
    if (!name.trim() || name.length > 160) throw Error('Invalid collection name');
    return this.db
      .transaction(() => {
        this.db.prepare('INSERT OR IGNORE INTO rag_collections(name) VALUES(?)').run(name);
        const c = this.require(name);
        return this.db
          .prepare(
            `INSERT INTO rag_sources(collection_id,kind,uri,depth,pages) VALUES(?,?,?,?,?) ON CONFLICT(collection_id,uri)
        DO UPDATE SET depth=excluded.depth,pages=excluded.pages,ticket=rag_sources.ticket+1 RETURNING *`,
          )
          .get(c.id, kind, uri, depth, pages) as Source;
      })
      .immediate();
  }
  link(id: number, project: number, enable: boolean): void {
    if (enable)
      this.db
        .prepare('INSERT OR IGNORE INTO rag_links(project_id,collection_id) VALUES(?,?)')
        .run(project, id);
    else this.db.prepare('DELETE FROM rag_links WHERE project_id=? AND collection_id=?').run(project, id);
  }
  sources(id: number): Source[] {
    return this.db.prepare('SELECT * FROM rag_sources WHERE collection_id=? ORDER BY id').all(id) as Source[];
  }
  sourceStart(id: number): number {
    return (
      this.db.prepare('UPDATE rag_sources SET ticket=ticket+1 WHERE id=? RETURNING ticket').get(id) as Source
    ).ticket;
  }
  failed(id: number, ticket: number, reason: string): void {
    this.db.prepare('UPDATE rag_sources SET error=? WHERE id=? AND ticket=?').run(reason, id, ticket);
  }
  reconcile(source: Source, ticket: number, passages: Passage[]): void {
    this.db
      .transaction(() => {
        if (!this.db.prepare('SELECT 1 FROM rag_sources WHERE id=? AND ticket=?').get(source.id, ticket))
          throw Error('Newer source update in progress');
        const existing = this.db.prepare('SELECT id FROM rag_passages WHERE source_id=?').all(source.id) as {
          id: string;
        }[];
        const remaining = new Set(existing.map((p) => p.id));
        const insert = this.db
          .prepare(`INSERT INTO rag_passages(id,source_id,collection_id,uri,title,heading,anchor,page,ordinal,content,hash)
        VALUES(@id,@source_id,@collection_id,@uri,@title,@heading,@anchor,@page,@ordinal,@content,@hash)
        ON CONFLICT(id) DO UPDATE SET ordinal=excluded.ordinal,title=excluded.title,heading=excluded.heading,hash=excluded.hash,content=excluded.content WHERE rag_passages.hash<>excluded.hash OR rag_passages.ordinal<>excluded.ordinal`);
        let changes = 0;
        for (const p of passages) {
          changes += insert.run(p).changes;
          remaining.delete(p.id);
        }
        const remove = this.db.prepare('DELETE FROM rag_passages WHERE id=?');
        for (const id of remaining) changes += remove.run(id).changes;
        this.db.prepare('UPDATE rag_sources SET error=NULL WHERE id=?').run(source.id);
        if (changes)
          this.db
            .prepare(
              'INSERT INTO rag_scopes(scope,revision) VALUES(?,1) ON CONFLICT(scope) DO UPDATE SET revision=revision+1',
            )
            .run('docs:' + source.collection_id);
      })
      .immediate();
  }
  passages(id: number): Passage[] {
    return this.db
      .prepare('SELECT * FROM rag_passages WHERE collection_id=? ORDER BY source_id,ordinal')
      .all(id) as Passage[];
  }
  count(id: number): number {
    return (
      this.db.prepare('SELECT count(*) AS n FROM rag_passages WHERE collection_id=?').get(id) as { n: number }
    ).n;
  }
  outline(collection: number, source: number, limit: number, offset: number) {
    return this.db
      .prepare(
        'SELECT id,heading,uri,page,anchor FROM rag_passages WHERE collection_id=? AND source_id=? ORDER BY ordinal LIMIT ? OFFSET ?',
      )
      .all(collection, source, limit, offset) as Pick<
      Passage,
      'id' | 'heading' | 'uri' | 'page' | 'anchor'
    >[];
  }
  find(id: string, allowed: number[]): Passage | undefined {
    return this.db
      .prepare('SELECT * FROM rag_passages WHERE id=? AND collection_id IN (SELECT value FROM json_each(?))')
      .get(id, JSON.stringify(allowed)) as Passage | undefined;
  }
  neighbors(p: Passage, radius: number): Passage[] {
    return this.db
      .prepare(
        'SELECT * FROM rag_passages WHERE source_id=? AND uri=? AND ordinal BETWEEN ? AND ? ORDER BY ordinal',
      )
      .all(p.source_id, p.uri, p.ordinal - radius, p.ordinal + radius) as Passage[];
  }
  lexical(id: number, text: string, limit: number): string[] {
    const q = ftsQuery(text);
    if (!q) return [];
    return (
      this.db
        .prepare(
          `SELECT p.id FROM rag_fts JOIN rag_passages p ON p.rowid=rag_fts.rowid WHERE rag_fts MATCH ? AND p.collection_id=? ORDER BY bm25(rag_fts,2,4,1),p.id LIMIT ?`,
        )
        .all(q, id, limit) as { id: string }[]
    ).map((p) => p.id);
  }
}
