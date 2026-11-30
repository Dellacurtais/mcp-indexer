import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import Database from 'better-sqlite3';
import { fixture, httpFixture } from '../../scripts/support/rag-fixture.mjs';
import { CodeStudioOpenRouterConnection } from '../../dist/adapters/outbound/sqlite/codestudio-openrouter-connection.js';
import { RemoteProfileModels } from '../../dist/adapters/outbound/models/remote-profile-models.js';
import { buildModelProfile } from '../../dist/application/retrieval/utils/build-model-profile.js';
import { SemanticIndex } from '../../dist/application/retrieval/semantic-index.js';
import { BASELINE_DDL } from '../../dist/adapters/outbound/sqlite/db/schema/baseline.js';
import { migrateRag } from '../../dist/adapters/outbound/sqlite/rag-schema.js';
import { SqliteGenerationStore } from '../../dist/adapters/outbound/sqlite/generation-store.js';

const base = 'https://openrouter.ai/api/v1';
const remote = { model: 'alternative/embedding', revision: 'r1', dimensions: 2 };

test('a public CLI probe exercises both remote routes without creating an index', async (t) => {
  const w = fixture(t);
  const server = await httpFixture(t);
  const args = [
    '--model',
    remote.model,
    '--revision',
    'r1',
    '--dimensions',
    '2',
    '--base-url',
    server.url + '/',
  ];
  const result = JSON.parse((await w.cli('probe', 'remote', ...args, '--reranker', 'alternate/rank')).stdout);
  assert.deepEqual(result.errors, []);
  assert.equal(result.embedding.nearest, 'button'); // The fixture assigns the query to its non-cache vector.
  assert.equal(result.embedding.dimensions, 2);
  assert.equal(result.embedding.passages, 2);
  assert.deepEqual(result.reranking.order, ['cache', 'button']);
  assert.deepEqual(server.requests, ['/embeddings', '/embeddings', '/rerank']);
  assert.equal(existsSync(w.env.MCP_INDEX_DB), false);
  delete w.env.MISSING_MODEL_PROBE_TOKEN;
  w.env.PROBE_SECOND_TOKEN = 'fixture-reranker';
  const failure = await w
    .cli(
      'probe',
      'remote',
      ...args,
      '--key-env',
      'MISSING_MODEL_PROBE_TOKEN',
      '--rerank-key-env',
      'PROBE_SECOND_TOKEN',
      '--reranker',
      'alternate/rank',
    )
    .then(
      () => null,
      (e) => e,
    );
  assert.equal(failure.code, 1);
  const partial = JSON.parse(failure.stdout);
  assert.equal(partial.errors.length, 1);
  assert.deepEqual(partial.reranking.order, ['cache', 'button']);
});

test('OpenRouter profiles persist the credential reference in both scopes and accept other model IDs', async (t) => {
  const w = fixture(t);
  await w.cli('docs', 'add', 'manual', w.docs);
  const flags = [
    'openrouter',
    '--model',
    remote.model,
    '--revision',
    'r1',
    '--dimensions',
    '2',
    '--use-codestudio',
  ];
  for (const command of [
    ['profile', w.repo],
    ['docs', 'profile', 'manual'],
  ]) {
    const p = JSON.parse((await w.cli(...command, ...flags)).stdout);
    assert.equal(p.credentialSource, 'codestudio-openrouter');
    assert.equal(p.endpoint, base + '/embeddings');
    assert.equal(p.reranker, undefined);
    assert.equal(p.keyEnv, undefined);
    assert.equal(p.model, remote.model);
  }
  const p = buildModelProfile('openrouter', { ...remote, reranker: 'another/ranker' });
  assert.equal(p.keyEnv, 'OPENROUTER_API_KEY');
  assert.equal(p.rerankEndpoint, base + '/rerank');
  assert.throws(() => buildModelProfile('openrouter', { ...remote, endpoint: 'https://example.invalid' }));
  assert.throws(() => buildModelProfile('remote', { ...remote, baseUrl: base, useCodestudio: true }));
});

test('the saved CodeStudio connection serves only official retrieval routes and reads rotated credentials', (t) => {
  const w = fixture(t),
    catalog = join(w.env.MCP_DATA_DIR, 'codestudio.db');
  const db = new Database(catalog);
  try {
    db.exec('CREATE TABLE provider_configs(id TEXT, api_key TEXT, base_url TEXT, enabled INTEGER)');
    db.prepare('INSERT INTO provider_configs VALUES(?,?,?,1)').run('openrouter', 'test-only', base + '/');
    const connection = new CodeStudioOpenRouterConnection(catalog);
    assert.throws(() => connection.credentialFor('https://example.invalid/rerank'));
    assert.equal(connection.credentialFor(base + '/embeddings'), 'test-only');
    db.prepare('UPDATE provider_configs SET api_key=?').run('rotated-test-value');
    assert.equal(connection.credentialFor(base + '/rerank'), 'rotated-test-value');
    db.prepare('UPDATE provider_configs SET base_url=?').run('https://example.invalid');
    assert.throws(() => connection.credentialFor(base + '/rerank'));
    db.prepare('UPDATE provider_configs SET base_url=?,enabled=0').run(base);
    assert.throws(() => connection.credentialFor(base + '/embeddings'));
  } finally {
    db.close();
  }
});

test('compatible providers preserve input roles, independent keys and result indices', async (t) => {
  const client = new RemoteProfileModels();
  const profile = buildModelProfile('remote', {
    ...remote,
    baseUrl: 'https://models.invalid/v1',
    rerankEndpoint: 'https://rank.invalid/v2/rerank',
    keyEnv: 'TEST_EMBED_VAR',
    rerankKeyEnv: 'TEST_RANK_VAR',
    reranker: 'other/ranker',
    protocol: 'input-type',
  });
  const oldEmbed = process.env.TEST_EMBED_VAR,
    oldRank = process.env.TEST_RANK_VAR;
  process.env.TEST_EMBED_VAR = 'embed-test';
  process.env.TEST_RANK_VAR = 'rank-test';
  t.after(() => {
    if (oldEmbed === undefined) delete process.env.TEST_EMBED_VAR;
    else process.env.TEST_EMBED_VAR = oldEmbed;
    if (oldRank === undefined) delete process.env.TEST_RANK_VAR;
    else process.env.TEST_RANK_VAR = oldRank;
  });
  const requests = [];
  let reply = {
    data: [
      { index: 1, embedding: [0, 1] },
      { index: 0, embedding: [1, 0] },
    ],
  };
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    requests.push({
      url,
      body: JSON.parse(init.body),
      auth: init.headers.Authorization,
      redirect: init.redirect,
    });
    return Response.json(reply);
  });
  assert.deepEqual(await client.embed(profile, ['one', 'two'], false), [
    [1, 0],
    [0, 1],
  ]);
  assert.equal(requests.at(-1).body.input_type, 'passage');
  assert.equal(requests.at(-1).auth, 'Bearer embed-test');
  reply = { data: [{ index: 0, embedding: [0, 1] }] };
  await client.embed(profile, ['question'], true);
  assert.deepEqual(requests.at(-1).body.input, ['question']);
  assert.equal(requests.at(-1).body.input_type, 'query');
  const candidates = [
    { id: 'a', text: 'one' },
    { id: 'b', text: 'two' },
  ];
  reply = { results: [{ index: 1 }, { index: 0 }] };
  assert.deepEqual(await client.rerank(profile, 'question', candidates), ['b', 'a']);
  assert.equal(requests.at(-1).url, profile.rerankEndpoint);
  assert.equal(requests.at(-1).auth, 'Bearer rank-test');
  assert.equal(requests.at(-1).redirect, 'error');
  reply = { results: [{ index: 2 }] };
  await assert.rejects(client.rerank(profile, 'question', candidates), /index/);
  reply = {
    data: [
      { index: 0, embedding: [1, 0] },
      { index: 0, embedding: [0, 1] },
    ],
  };
  await assert.rejects(client.embed(profile, ['a', 'b'], false), /index/);
  reply = { data: [{ index: 0, embedding: [1] }] };
  await assert.rejects(client.embed(profile, ['a'], false), /dimensions/);
});

test('credential changes apply immediately and survive configuring an unpublished model', async () => {
  const db = new Database(':memory:');
  try {
    db.exec(BASELINE_DDL);
    migrateRag(db);
    const store = new SqliteGenerationStore(db);
    const original = buildModelProfile('openrouter', remote);
    const scope = 'code:1';
    const seen = [];
    const index = new SemanticIndex(store, {
      embed: async (profile, texts) => {
        seen.push(profile);
        return texts.map(() => [0, 1]);
      },
    });
    const items = [{ key: 'f:1', entity: 'f:1', kind: 'file', text: 'example', hash: 'example' }];
    store.configure(scope, original);
    const generation = await index.rebuild(scope, items);
    const changed = buildModelProfile('openrouter', { ...remote, useCodestudio: true });
    store.configure(scope, changed);
    assert.equal((await index.rebuild(scope, items)).embedded, 0);
    assert.equal((await index.query(scope, 'test', ['file'], 1)).generation, generation.id);
    assert.deepEqual(seen.at(-1), changed);
    store.configure(scope, { ...changed, model: 'new-space' });
    assert.equal((await index.query(scope, 'test', ['file'], 1)).generation, generation.id);
    assert.deepEqual(seen.at(-1), changed);
  } finally {
    db.close();
  }
});
