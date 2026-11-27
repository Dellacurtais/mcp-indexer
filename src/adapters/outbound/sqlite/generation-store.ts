import type { Database } from 'better-sqlite3';
import type { GenerationPort } from '../../../application/ports/interfaces/semantic-index.js';
import {
  e5Profile,
  type Generation,
  type IndexItem,
  type Neighbor,
  type Scope,
  type SemanticProfile,
  type VectorKind,
} from '../../../domain/retrieval/profiles.js';
import { loadNativeModule as require } from './constants/native-modules.js';
import { vectorSpace } from '../../../domain/retrieval/utils/vector-space.js';

import type {
  DistanceRow,
  GenerationId,
  ProfileRow,
  RevisionRow,
  RowId,
  VectorCount,
} from './interfaces/generation-rows.js';
import type { StoredGeneration } from './interfaces/stored-generation.js';
import { generationTable as table } from './utils/generation-table.js';

export class SqliteGenerationStore implements GenerationPort {
  private loaded = false;
  constructor(private readonly db: Database) {}
  private load(): void {
    if (this.loaded) return;
    require('sqlite-vec').load(this.db);
    this.loaded = true;
  }
  profile(scope: Scope): SemanticProfile {
    const row = this.db.prepare('SELECT profile FROM rag_scopes WHERE scope=?').get(scope) as
      | ProfileRow
      | undefined;
    return row?.profile ? JSON.parse(row.profile) : e5Profile;
  }
  configure(scope: Scope, profile: SemanticProfile): void {
    if (!Number.isInteger(profile.dimensions) || profile.dimensions < 1 || profile.dimensions > 8192)
      throw Error('Dimensions must be between 1 and 8192');
    this.db
      .transaction(() => {
        this.db
          .prepare(
            'INSERT INTO rag_scopes(scope,profile) VALUES(?,?) ON CONFLICT(scope) DO UPDATE SET profile=excluded.profile, building=NULL',
          )
          .run(scope, JSON.stringify(profile));
        const active = this.active(scope);
        if (active && vectorSpace(active.profile) === vectorSpace(profile)) {
          // Keep the published space queryable with its current credential during the next rebuild.
          const updated = {
            ...active.profile,
            keyEnv: profile.keyEnv,
            credentialSource: profile.credentialSource,
          };
          this.db
            .prepare('UPDATE rag_generations SET profile=? WHERE id=?')
            .run(JSON.stringify(updated), active.id);
        }
      })
      .immediate();
  }
  active(scope: Scope): Generation | undefined {
    const row = this.db
      .prepare('SELECT g.* FROM rag_scopes s JOIN rag_generations g ON s.active=g.id WHERE s.scope=?')
      .get(scope) as StoredGeneration | undefined;
    if (row)
      return { id: row.id, profile: JSON.parse(row.profile), manifest: row.manifest, expected: row.expected };
  }
  revision(scope: Scope): number {
    return (
      (this.db.prepare('SELECT revision FROM rag_scopes WHERE scope=?').get(scope) as RevisionRow | undefined)
        ?.revision ?? 0
    );
  }
  advance(scope: Scope): number {
    const row = this.db
      .prepare(
        'INSERT INTO rag_scopes(scope,revision) VALUES(?,1) ON CONFLICT(scope) DO UPDATE SET revision=revision+1,building=NULL RETURNING revision',
      )
      .get(scope) as RevisionRow;
    return row.revision;
  }
  begin(
    scope: Scope,
    profile: SemanticProfile,
    manifest: string,
    expected: number,
    revision: number,
  ): number {
    this.load();
    return this.db
      .transaction(() => {
        this.db.prepare('INSERT OR IGNORE INTO rag_scopes(scope) VALUES(?)').run(scope);
        if (this.revision(scope) !== revision) throw Error('Source changed before indexing');
        if (JSON.stringify(this.profile(scope)) !== JSON.stringify(profile))
          throw Error('Profile changed before indexing');
        const inserted = this.db
          .prepare(
            'INSERT INTO rag_generations(scope,profile,manifest,expected,revision) SELECT scope,?,?,?,revision FROM rag_scopes WHERE scope=?',
          )
          .run(JSON.stringify(profile), manifest, expected, scope);
        const id = Number(inserted.lastInsertRowid);
        this.db.exec(
          `CREATE VIRTUAL TABLE ${table(id)} USING vec0(embedding float[${profile.dimensions}],kind TEXT)`,
        );
        this.db.prepare('UPDATE rag_scopes SET building=? WHERE scope=?').run(id, scope);
        return id;
      })
      .immediate();
  }
  copyUnchanged(id: number, old: number, items: IndexItem[]): Set<string> {
    const find = this.db.prepare('SELECT rowid FROM rag_items WHERE gen=? AND item_key=? AND hash=?');
    const copy = this.db.prepare(
      `INSERT INTO ${table(id)}(rowid,embedding,kind) SELECT ?,embedding,kind FROM ${table(old)} WHERE rowid=?`,
    );
    const insert = this.db.prepare('INSERT INTO rag_items(gen,item_key,entity,kind,hash) VALUES(?,?,?,?,?)');
    return this.db
      .transaction(() => {
        const found = new Set<string>();
        for (const item of items) {
          const previous = find.get(old, item.key, item.hash) as RowId | undefined;
          if (!previous) continue;
          const row = insert.run(id, item.key, item.entity, item.kind, item.hash);
          if (!copy.run(BigInt(row.lastInsertRowid), BigInt(previous.rowid)).changes)
            throw Error('Previous generation has a missing vector');
          found.add(item.key);
        }
        return found;
      })
      .immediate();
  }
  write(id: number, items: IndexItem[], vectors: number[][], dimensions: number): void {
    if (items.length !== vectors.length) throw Error('Embedding count differs from input count');
    const insert = this.db.prepare('INSERT INTO rag_items(gen,item_key,entity,kind,hash) VALUES(?,?,?,?,?)');
    const put = this.db.prepare(`INSERT INTO ${table(id)}(rowid,embedding,kind) VALUES(?,?,?)`);
    this.db
      .transaction(() => {
        items.forEach((item, i) => {
          const values = vectors[i];
          if (values.length !== dimensions || !values.every(Number.isFinite))
            throw Error('Invalid vector dimensions or values');
          const row = insert.run(id, item.key, item.entity, item.kind, item.hash);
          put.run(BigInt(row.lastInsertRowid), new Float32Array(values), item.kind);
        });
      })
      .immediate();
  }
  publish(scope: Scope, id: number): void {
    this.db
      .transaction(() => {
        const previous = this.active(scope)?.id ?? 0;
        const count = this.db.prepare(`SELECT count(*) AS n FROM ${table(id)}`).get() as VectorCount;
        const changed = this.db
          .prepare(
            `UPDATE rag_scopes SET active=?, building=NULL WHERE scope=? AND building=?
        AND EXISTS(SELECT 1 FROM rag_generations g WHERE g.id=? AND g.expected=? AND g.revision=rag_scopes.revision
        AND g.expected=(SELECT COUNT(*) FROM rag_items WHERE gen=g.id))`,
          )
          .run(id, scope, id, id, count.n);
        if (!changed.changes)
          throw Error('Index changed during build or coverage incomplete. Retry indexing.');
        if (scope.startsWith('code:')) {
          this.db
            .prepare('UPDATE projects SET last_indexed=? WHERE id=?')
            .run(new Date().toISOString(), Number(scope.slice(5)));
        }
        const obsolete = this.db
          .prepare('SELECT id FROM rag_generations WHERE scope=? AND id<? AND id<>?')
          .all(scope, id, previous) as GenerationId[];
        for (const row of obsolete) this.drop(row.id);
      })
      .immediate();
  }
  private drop(id: number): void {
    this.db.exec('DROP TABLE IF EXISTS ' + table(id));
    this.db.prepare('DELETE FROM rag_items WHERE gen=?').run(id);
    this.db.prepare('DELETE FROM rag_generations WHERE id=?').run(id);
  }
  discard(id: number): void {
    this.db
      .transaction(() => {
        this.db.prepare('UPDATE rag_scopes SET building=NULL WHERE building=?').run(id);
        if (!this.db.prepare('SELECT 1 FROM rag_scopes WHERE active=?').get(id)) this.drop(id);
      })
      .immediate();
  }
  nearest(id: number, values: number[], kinds: VectorKind[], limit: number): Neighbor[] {
    this.load();
    const query = this.db.prepare(`SELECT i.entity,i.kind,i.hash,i.item_key AS itemKey,n.distance FROM
      (SELECT rowid,distance FROM ${table(id)} WHERE embedding MATCH ? AND k=? AND kind=?) n
      JOIN rag_items i ON i.rowid=n.rowid WHERE i.gen=? ORDER BY n.distance`);
    const unique = new Map<string, Neighbor>();
    for (const kind of kinds) {
      const rows = query.all(new Float32Array(values), Math.min(4096, limit * 6), kind, id) as DistanceRow[];
      for (const row of rows) {
        const score = 1 / (1 + row.distance);
        if ((unique.get(row.entity)?.score ?? -1) < score)
          unique.set(row.entity, {
            entity: row.entity,
            kind: row.kind,
            hash: row.hash,
            itemKey: row.itemKey,
            score,
          });
      }
    }
    return [...unique.values()]
      .sort((a, b) => b.score - a.score || a.entity.localeCompare(b.entity))
      .slice(0, limit);
  }
}
