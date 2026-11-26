import type { Database } from 'better-sqlite3';

export function migrateRag(db: Database): void {
  db.transaction(() => {
    if (db.prepare('SELECT 1 FROM schema_version WHERE version=2').get()) return;
    db.exec(`
      CREATE TABLE rag_collections(id INTEGER PRIMARY KEY, name TEXT NOT NULL UNIQUE);
      CREATE TABLE rag_links(project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE, collection_id INTEGER NOT NULL REFERENCES rag_collections(id) ON DELETE CASCADE, PRIMARY KEY(project_id, collection_id));
      CREATE TABLE rag_sources(id INTEGER PRIMARY KEY, collection_id INTEGER NOT NULL REFERENCES rag_collections(id) ON DELETE CASCADE, kind TEXT NOT NULL, uri TEXT NOT NULL, depth INTEGER NOT NULL, pages INTEGER NOT NULL, ticket INTEGER NOT NULL DEFAULT 0, error TEXT, UNIQUE(collection_id,uri));
      CREATE TABLE rag_passages(rowid INTEGER PRIMARY KEY, id TEXT NOT NULL UNIQUE, collection_id INTEGER NOT NULL, source_id INTEGER NOT NULL REFERENCES rag_sources(id) ON DELETE CASCADE, uri TEXT NOT NULL, title TEXT NOT NULL, heading TEXT NOT NULL, anchor TEXT NOT NULL, page INTEGER, ordinal INTEGER NOT NULL, content TEXT NOT NULL, hash TEXT NOT NULL);
      CREATE INDEX rag_passages_source ON rag_passages(source_id,ordinal);
      CREATE INDEX rag_passages_collection ON rag_passages(collection_id);
      CREATE VIRTUAL TABLE rag_fts USING fts5(title,heading,content,content=rag_passages,content_rowid=rowid,tokenize='unicode61 remove_diacritics 2');
      CREATE TRIGGER rag_ai AFTER INSERT ON rag_passages BEGIN INSERT INTO rag_fts(rowid,title,heading,content) VALUES(new.rowid,new.title,new.heading,new.content); END;
      CREATE TRIGGER rag_ad AFTER DELETE ON rag_passages BEGIN INSERT INTO rag_fts(rag_fts,rowid,title,heading,content) VALUES('delete',old.rowid,old.title,old.heading,old.content); END;
      CREATE TRIGGER rag_au AFTER UPDATE OF title,heading,content ON rag_passages BEGIN
        INSERT INTO rag_fts(rag_fts,rowid,title,heading,content) VALUES('delete',old.rowid,old.title,old.heading,old.content);
        INSERT INTO rag_fts(rowid,title,heading,content) VALUES(new.rowid,new.title,new.heading,new.content); END;
      CREATE TABLE rag_scopes(scope TEXT PRIMARY KEY, profile TEXT, active INTEGER, building INTEGER, revision INTEGER NOT NULL DEFAULT 0);
      CREATE TABLE rag_generations(id INTEGER PRIMARY KEY AUTOINCREMENT,scope TEXT NOT NULL,profile TEXT NOT NULL,manifest TEXT NOT NULL,expected INTEGER NOT NULL,revision INTEGER NOT NULL);
      CREATE TABLE rag_items(rowid INTEGER PRIMARY KEY, gen INTEGER NOT NULL REFERENCES rag_generations(id) ON DELETE CASCADE, item_key TEXT NOT NULL,entity TEXT NOT NULL,kind TEXT NOT NULL,hash TEXT NOT NULL, UNIQUE(gen,item_key));
      INSERT INTO schema_version(version,name) VALUES(2,'RAG collections and immutable semantic generations');
    `);
  }).immediate();
}
