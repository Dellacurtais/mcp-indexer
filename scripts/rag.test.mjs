import { Worker } from 'node:worker_threads';
import { createRequire } from 'node:module';
import { once } from 'node:events';
import { CodeIndexDB } from '../dist/adapters/outbound/sqlite/db.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync, unlinkSync, renameSync } from 'node:fs';
import { join } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import Database from 'better-sqlite3';
import { fixture, httpFixture, writePdf, call, json } from './support/rag-fixture.mjs';
import { BASELINE_DDL } from '../dist/adapters/outbound/sqlite/db/schema/baseline.js';
import { migrateRag } from '../dist/adapters/outbound/sqlite/rag-schema.js';
import { SqliteGenerationStore } from '../dist/adapters/outbound/sqlite/generation-store.js';
import { SemanticIndex } from '../dist/application/retrieval/semantic-index.js';
import { SearchCode } from '../dist/application/code/search-code.js';
import { buildDashboardApp } from '../dist/adapters/inbound/dashboard/server.js';

const profile = {
  model: 'controlled-2d',
  dimensions: 2,
  provider: 'remote',
  revision: 'one',
  protocol: 'plain',
};
const item = (key, entity, kind, text) => ({ key, entity, kind, text, hash: text });

test('symbol body and group evidence survive the type filter, with one vote per symbol', async () => {
  const db = new Database(':memory:');
  db.exec(BASELINE_DDL);
  migrateRag(db);
  try {
    const store = new SqliteGenerationStore(db);
    store.configure('code:1', profile);
    const models = {
      embed: async (_p, texts) =>
        texts.map((s) => (s === 'other' ? [0, 1] : s === 'distant' ? [0.7, 0.7] : [1, 0])),
    };
    const semantic = new SemanticIndex(store, models);
    await semantic.rebuild('code:1', [
      item('sig1', 's:1', 'symbol', 'other'),
      item('body1', 's:1', 'symbol_body', 'target'),
      item('group1', 's:1', 'symbol_group', 'target'),
      item('sig2', 's:2', 'symbol', 'distant'),
      item('file', 'f:3', 'file', 'target'),
    ]);
    const corpus = {
      lexical: () => [],
      hydrate: (_, id) => ({ id: +id.slice(2), file_path: id + '.ts', name: 'symbol' + id }),
      legacy: () => {
        throw Error('unexpected legacy search');
      },
    };
    const { results } = await new SearchCode(corpus, semantic).searchWithDiag(
      1,
      'sample',
      'How does the state change?',
      { mode: 'vector', type: 'symbols', limit: 2 },
    );
    assert.deepEqual(
      results.map((r) => [r.id, r.type]),
      [
        [1, 'symbol'],
        [2, 'symbol'],
      ],
    );
  } finally {
    db.close();
  }
});

test('generation publication verifies coverage and preserves previous readers on abort, model failure and superseding updates', async () => {
  const db = new Database(':memory:');
  db.exec(BASELINE_DDL);
  migrateRag(db);
  migrateRag(db);
  try {
    const store = new SqliteGenerationStore(db);
    store.configure('docs:1', profile);
    const models = { embed: async (_p, inputs) => inputs.map(() => [1, 0]) };
    const engine = new SemanticIndex(store, models);
    const rows = [item('one', 'one', 'passage', 'first')];
    const first = await engine.rebuild('docs:1', rows);
    assert.equal(first.embedded, 1);
    assert.equal((await engine.rebuild('docs:1', rows)).embedded, 0);
    const second = await engine.rebuild('docs:1', [...rows, item('two', 'two', 'passage', 'second')]);
    assert.equal(second.embedded, 1);
    store.configure('docs:1', { ...profile, revision: 'two' });
    const original = models.embed;
    let release, started;
    const pending = new Promise((resolve) => (started = resolve));
    const gate = new Promise((resolve) => (release = resolve));
    models.embed = async (p, input, query) => {
      if (!query) {
        started();
        await gate;
      }
      return original(p, input);
    };
    const ctrl = new AbortController();
    const blocked = engine.rebuild('docs:1', rows, ctrl.signal);
    await pending;
    assert.equal((await engine.query('docs:1', 'find', ['passage'], 1)).generation, second.id);
    ctrl.abort();
    release();
    await assert.rejects(blocked);
    assert.equal(store.active('docs:1').id, second.id);
    models.embed = async () => [[NaN]];
    await assert.rejects(engine.rebuild('docs:1', rows));
    assert.equal(store.active('docs:1').id, second.id);
    models.embed = original;
    const revision = store.revision('docs:1');
    const staged = store.begin('docs:1', store.profile('docs:1'), 'partial', 2, revision);
    store.write(staged, rows, [[1, 0]], 2);
    assert.throws(() => store.publish('docs:1', staged));
    store.advance('docs:1');
    store.discard(staged);
    await assert.rejects(engine.rebuild('docs:1', rows, undefined, undefined, revision));
    assert.notEqual((await engine.rebuild('docs:1', rows)).id, second.id);
  } finally {
    db.close();
  }
});

test(
  'CLI, dashboard and scoped stdio tools share incremental Markdown, TXT, HTML, PDF and website evidence',
  { timeout: 120000 },
  async (t) => {
    const w = fixture(t),
      web = await httpFixture(t);
    const previous = process.env.MCP_INDEX_DB;
    process.env.MCP_INDEX_DB = w.env.MCP_INDEX_DB;
    t.after(() => {
      if (previous === undefined) delete process.env.MCP_INDEX_DB;
      else process.env.MCP_INDEX_DB = previous;
    });
    const legacy = new Database(w.env.MCP_INDEX_DB);
    legacy.exec(BASELINE_DDL);
    legacy.prepare("INSERT INTO schema_version(version,name) VALUES(1,'baseline')").run();
    legacy.prepare('INSERT INTO projects(name,root_path) VALUES(?,?)').run('sample', w.repo);
    legacy.close();
    const manual = join(w.docs, 'guide.md'),
      guide =
        '# Recovery\n\n## Cache\n\nCall restoreCache to reload the saved snapshot.\n\n\u0060\u0060\u0060ts\nrestoreCache();\n\u0060\u0060\u0060\n\n## Limits\n\nLocal storage limits.';
    writeFileSync(manual, guide);
    writeFileSync(join(w.docs, 'plain.txt'), 'UniquePlain text');
    writeFileSync(
      join(w.docs, 'example.html'),
      '<article><h2 id="clock">Timekeeping</h2><p>UniqueClock</p></article>',
    );
    writePdf(join(w.docs, 'sample.pdf'));
    const dash = buildDashboardApp();
    t.after(() => dash.close());
    const route = async (path, body) => {
      const r = await dash.request(
        '/api/docs' + path,
        body === undefined
          ? {}
          : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) },
      );
      assert.equal(r.status, 200, await r.clone().text());
      return r.json();
    };
    const local = await route('/source', { name: 'manual', source: w.docs });
    assert.ok((await route('')).some((c) => c.name === 'manual'));
    await w.cli('docs', 'add', 'manual', web.url + '/guide', '--depth', '1', '--pages', '2');
    const modelArgs = [
      'remote',
      '--model',
      'fixture',
      '--revision',
      'r1',
      '--dimensions',
      '2',
      '--endpoint',
      web.url + '/embeddings',
    ];
    await w.cli('docs', 'profile', 'manual', ...modelArgs);
    await w.cli('profile', w.repo, ...modelArgs);
    await w.cli('index', w.repo);
    const status = (await w.cli('status', w.repo)).stdout;
    assert.match(status, /last indexed: \d{4}-\d{2}-\d{2}/);
    assert.match(status, /files 100%\s+symbols 100%\s+bodies 100%/);
    await w.cli('index', w.other, '--no-embeddings');
    const built = await route('/manual/index', {});
    assert.deepEqual(built.errors, []);
    assert.ok(built.embedded >= 7);
    assert.equal((await route('/manual')).active.expected, built.passages);
    assert.equal((await route('/manual/index', {})).embedded, 0);
    assert.ok(web.requests.includes('/topic'));
    assert.ok(!web.requests.includes('/secret') && !web.requests.includes('/deeper'));
    await w.cli('docs', 'link', 'manual', w.repo);
    await w.cli('docs', 'link', 'manual', w.other);
    await route('/manual/link', { project: w.other, enabled: false });
    const collection = await w.serve('--collection', 'manual'),
      allowed = await w.serve(w.repo, '--no-watch'),
      excluded = await w.serve(w.other, '--no-watch');
    try {
      assert.deepEqual((await collection.listTools()).tools.map((v) => v.name).sort(), [
        'rag_doc_outline',
        'rag_read_doc',
        'rag_search_docs',
      ]);
      const search = (client, query) => json(client, 'rag_search_docs', { query, mode: 'fts' });
      const hit = (await search(collection, 'restoreCache')).hits[0];
      await route('/manual/profile', {
        profile: 'remote',
        model: 'fixture',
        revision: 'r1',
        dimensions: 2,
        endpoint: web.url + '/embeddings',
        reranker: 'fixture-reranker',
        rerankEndpoint: web.url + '/rerank',
      });
      const reranked = await json(collection, 'rag_search_docs', { query: 'saved snapshot', mode: 'hybrid' });
      assert.ok(
        reranked.hits.length > 1 && !reranked.diagnostics.degraded.length && web.requests.includes('/rerank'),
      );
      assert.equal((await route('/manual/index', {})).generation, built.generation);
      await route('/manual/profile', {
        profile: 'remote',
        model: 'fixture',
        revision: 'r1',
        dimensions: 2,
        endpoint: web.url + '/embeddings',
      });
      assert.equal(hit.anchor, 'cache');
      assert.match((await route('/manual/read/' + hit.id)).content, /restoreCache/);
      await route('/source', { name: 'separate', source: w.other });
      const forbidden = await dash.request('/api/docs/separate/read/' + hit.id);
      assert.equal(forbidden.status, 400);
      assert.deepEqual(await forbidden.json(), { error: 'Passage unavailable in this scope' });
      assert.match((await search(allowed, 'UniqueClock')).hits[0].uri, /example.html/);
      assert.equal((await search(allowed, 'PDFfolio')).hits[0].page, 1);
      assert.equal((await search(allowed, 'Webtopic')).hits[0].anchor, 'web-anchor');
      const page = await json(allowed, 'rag_read_doc', { chunk_id: hit.id, limit: 8, neighbors: 1 });
      assert.equal(page.next_offset, 8);
      assert.ok(page.neighbors.length);
      assert.match(
        (await json(allowed, 'rag_read_doc', { chunk_id: hit.id, offset: 8 })).content,
        /saved snapshot/,
      );
      assert.deepEqual((await search(excluded, 'restoreCache')).hits, []);
      await assert.rejects(json(excluded, 'rag_read_doc', { chunk_id: hit.id, neighbors: 1 }));
      await assert.rejects(json(excluded, 'rag_doc_outline', { source_id: local.id }));
      assert.ok((await json(allowed, 'rag_doc_outline', { source_id: local.id, limit: 1 })).next_offset);
      assert.deepEqual((await json(excluded, 'rag_doc_outline', {})).items, []);
      const mixed = await call(allowed, 'pack_context', { query: 'restoreCache', sources: ['code', 'docs'] });
      assert.ok(mixed.includes(hit.id));
      assert.match(mixed, /cache.ts:\d/);
      assert.ok(!(await call(allowed, 'pack_context', { query: 'restoreCache' })).includes(hit.id));
      const started = performance.now();
      writeFileSync(manual, guide.replace('saved snapshot', 'updated snapshot'));
      await route('/manual/index', {});
      const edited = await json(allowed, 'rag_read_doc', { chunk_id: hit.id });
      assert.match(edited.content, /updated snapshot/);
      assert.notEqual(edited.hash, hit.hash);
      t.diagnostic(
        'Document edit to searchable revision: ' + Math.round(performance.now() - started) + ' ms',
      );
      unlinkSync(join(w.docs, 'plain.txt'));
      await route('/manual/index', {});
      assert.deepEqual((await search(allowed, 'UniquePlain')).hits, []);
      renameSync(w.docs, w.docs + '-disconnected');
      web.state.offline = true;
      const stale = await route('/manual/index', {});
      assert.equal(stale.errors.length, 2);
      assert.equal((await search(collection, 'Webtopic')).hits.length, 1);
      assert.ok((await search(allowed, 'restoreCache')).hits.length);
      const badProfile = [...modelArgs];
      badProfile[badProfile.length - 1] = web.url + '/missing';
      await w.cli('docs', 'profile', 'manual', ...badProfile);
      const failure = await route('/manual/index', {});
      assert.ok(failure.errors.some((s) => s.includes('Semantics')));
      assert.equal((await route('/manual')).active.profile.revision, 'r1');
      const noVectors = await w.cli('docs', 'add', 'lexical', join(w.docs + '-disconnected', 'guide.md'));
      assert.ok(noVectors.stdout);
      await w.cli('docs', 'index', 'lexical', '--no-embeddings');
      const degraded = await route('/lexical/search', { query: 'restoreCache', mode: 'vector' });
      assert.ok(degraded.hits.length && degraded.diagnostics.degraded.length);
    } finally {
      await Promise.all([collection.close(), allowed.close(), excluded.close()]);
    }
  },
);

test('a live stdio reader sees watched code edits and deletion', { timeout: 45000 }, async (t) => {
  const w = fixture(t);
  await w.cli('index', w.repo, '--no-embeddings');
  const client = await w.serve(w.repo, '--no-embeddings');
  try {
    const search = async (q) =>
      (await call(client, 'search', { query: q, mode: 'fts', type: 'symbols' })).includes(
        '[symbol] ' + q + ' ',
      );
    assert.ok(await search('restoreCache'));
    await wait(700);
    const start = performance.now();
    const file = join(w.repo, 'cache.ts');
    writeFileSync(file, 'export function newSnapshotName() { return true; }\n');
    async function until(fn) {
      const until = Date.now() + 14000;
      while (Date.now() < until) {
        if (await fn()) return;
        await wait(200);
      }
      assert.fail('watch update timed out');
    }
    await until(() => search('newSnapshotName'));
    t.diagnostic('Watched code edit to searchable symbol: ' + Math.round(performance.now() - start) + ' ms');
    assert.ok(!(await search('restoreCache')));
    unlinkSync(file);
    await until(async () => !(await search('newSnapshotName')));
  } finally {
    await client.close();
  }
});

test('a structural write reserves the WAL writer before reading the previous file revision', async (t) => {
  const w = fixture(t),
    db = new CodeIndexDB(w.env.MCP_INDEX_DB);
  const project = db.createProject('sample', w.repo);
  const flags = new Int32Array(new SharedArrayBuffer(8));
  const worker = new Worker(
    "const {workerData,parentPort}=require('node:worker_threads'); const sqlite = require(workerData.driver);const db=new sqlite(workerData.path);db.pragma('busy_timeout = 80');const flags=new Int32Array(workerData.flags);parentPort.postMessage('ready');Atomics.wait(flags,0,0,5000);let code=2;try{db.prepare('UPDATE projects SET description=? WHERE id=?').run('other writer',workerData.id);}catch(error){code=error.code==='SQLITE_BUSY'?1:3;}finally{db.close();Atomics.store(flags,1,code);Atomics.notify(flags,1);}",
    {
      eval: true,
      workerData: {
        driver: createRequire(import.meta.url).resolve('better-sqlite3'),
        path: w.env.MCP_INDEX_DB,
        flags: flags.buffer,
        id: project.id,
      },
    },
  );
  try {
    await once(worker, 'message');
    db.indexTransaction(project.id, () => {
      db.raw().prepare('SELECT description FROM projects WHERE id=?').get(project.id);
      Atomics.store(flags, 0, 1);
      Atomics.notify(flags, 0);
      Atomics.wait(flags, 1, 0, 5000);
      assert.equal(Atomics.load(flags, 1), 1);
      db.raw().prepare('UPDATE projects SET description=? WHERE id=?').run('primary writer', project.id);
    });
  } finally {
    await worker.terminate();
    db.close();
  }
});
