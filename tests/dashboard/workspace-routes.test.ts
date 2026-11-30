import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { basename, join } from 'node:path';
import test from 'node:test';
import { DashboardModelSessions } from '../../src/bootstrap/dashboard-model-sessions.js';
import { buildDashboardApp } from '../../src/adapters/inbound/dashboard/server.js';
import { exploreRoutes } from '../../src/adapters/inbound/dashboard/routes/explore.js';
import { searchRoutes } from '../../src/adapters/inbound/dashboard/routes/search.js';
import { CodeIndexDB } from '../../src/adapters/outbound/sqlite/db.js';
import { SearchProject } from '../../src/application/code/search-project.js';
import { BrowseExploreRuns } from '../../src/application/explorer/browse-explore-runs.js';
import { temporaryDirectory } from './providers/utils/temporary-directory.js';

test('project and documentation routes share the database, preserve the HTTP shapes and roll back a failed link', async (t) => {
  const dir = temporaryDirectory(t);
  const path = join(dir, 'workspace.db'),
    project = join(dir, 'workspace'),
    other = join(dir, 'other');
  mkdirSync(project);
  mkdirSync(other);
  const saved = { MCP_INDEX_DB: process.env.MCP_INDEX_DB, MCP_DATA_DIR: process.env.MCP_DATA_DIR };
  Object.assign(process.env, { MCP_INDEX_DB: path, MCP_DATA_DIR: dir });
  t.after(() => {
    for (const [key, value] of Object.entries(saved)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });
  const app = buildDashboardApp();
  t.after(() => app.close());
  const post = (url: string, data: unknown, origin?: string) =>
    app.request('/api/' + url, {
      method: 'POST',
      body: JSON.stringify(data),
      headers: origin ? { Origin: origin } : {},
    });
  assert.equal((await post('projects', {})).status, 400);
  assert.equal((await post('projects', { rootPath: join(dir, 'missing') })).status, 400);
  const registration = await (await post('projects', { rootPath: project })).json();
  assert.deepEqual(registration, {
    project: { id: registration.project.id, name: basename(project), root_path: project },
    already_existed: false,
  });
  assert.deepEqual(await (await post('projects', { rootPath: project })).json(), {
    ...registration,
    already_existed: true,
  });
  const status = await (await app.request('/api/projects/' + registration.project.id + '/status')).json();
  assert.deepEqual(status.project, registration.project);
  assert.deepEqual(status.coverage.files, { embedded: 0, total: 0 });
  const projectProfileUrl = 'projects/' + registration.project.id + '/profile';
  const profile = { profile: 'openai', model: 'text-embedding-3-small', revision: 'test', dimensions: 1536 };
  assert.equal((await post(projectProfileUrl, profile, 'https://other.invalid')).status, 403);
  assert.equal(
    (await post(projectProfileUrl, { ...profile, endpoint: 'https://other.invalid/embeddings' })).status,
    400,
  );
  const savedProfile = await (await post(projectProfileUrl, profile)).json();
  assert.equal(savedProfile.endpoint, 'https://api.openai.com/v1/embeddings');
  assert.equal(savedProfile.keyEnv, 'OPENAI_API_KEY');
  assert.equal(savedProfile.protocol, 'plain');
  assert.deepEqual(await (await app.request('/api/' + projectProfileUrl)).json(), { profile: savedProfile });
  assert.equal((await post('projects/987/profile', profile)).status, 404);
  assert.equal((await app.request('/api/projects/987/status')).status, 404);
  assert.equal((await app.request('/api/projects/NaN/status')).status, 400);
  assert.deepEqual(
    await (
      await post('search', { projectId: registration.project.id, query: 'anything', mode: 'fts' })
    ).json(),
    { error: 'project not indexed yet', results: [] },
  );
  assert.equal(
    (await post('docs/source', { name: 'reference', source: dir }, 'https://different.invalid')).status,
    403,
  );
  assert.deepEqual(await (await app.request('/api/docs')).json(), []);
  assert.equal((await post('docs/source', { name: 'reference', source: dir })).status, 200);
  const current = await (await app.request('/api/docs/reference')).json();
  assert.equal(current.collection.name, 'reference');
  assert.equal(current.sources.length, 1);
  assert.equal(current.passages, 0);
  assert.ok(current.profile.model);
  assert.equal((await post('docs/reference/profile', { profile: 'invalid' })).status, 400);
  assert.equal((await post('docs/reference/search', { query: 'hi', mode: 'fts', limit: 0 })).status, 400);
  const trigger = new CodeIndexDB(path);
  try {
    trigger
      .raw()
      .exec(
        "CREATE TRIGGER reject_link BEFORE INSERT ON rag_links BEGIN SELECT RAISE(ABORT, 'rejected link'); END",
      );
  } finally {
    trigger.close();
  }
  assert.equal((await post('docs/reference/link', { project: other })).status, 400);
  const list = await (await app.request('/api/projects')).json();
  assert.deepEqual(
    list.projects.map((p: { root_path: string }) => p.root_path),
    [project],
  );
  const db = new CodeIndexDB(path);
  try {
    db.raw().exec('DROP TRIGGER reject_link');
  } finally {
    db.close();
  }
  assert.deepEqual(await (await post('docs/reference/link', { project: other })).json(), {
    project: 'other',
    linked: true,
  });
  assert.deepEqual(await (await post('docs/reference/link', { project: other, enabled: false })).json(), {
    project: 'other',
    linked: false,
  });
});

test('search gives an explicit root priority, keeps dashboard limits and distinguishes empty, invalid and failed requests', async () => {
  let byId = 0;
  const calls: unknown[] = [];
  const search = new SearchProject(
    {
      find(id) {
        byId++;
        return id === 1 ? { id, name: 'saved', root_path: 'saved' } : undefined;
      },
    },
    {
      resolve(root) {
        return { root, name: root };
      },
    },
    async (root, work) =>
      work({
        name: root,
        fileCount: 1,
        async search(query, options) {
          calls.push([root, query, options]);
          if (query === 'unavailable') throw Error('index unavailable');
          return [];
        },
      }),
  );
  const app = searchRoutes(search);
  const post = (value: unknown) => app.request('/search', { method: 'POST', body: JSON.stringify(value) });
  assert.deepEqual(
    await (
      await post({
        projectId: 1,
        rootPath: 'chosen',
        query: 'terms',
        mode: 'hybrid',
        type: 'files',
        limit: 1000,
      })
    ).json(),
    { project: 'chosen', results: [] },
  );
  assert.equal(byId, 0);
  await post({ projectId: '1', query: 'normal' });
  await post({ projectId: 1, query: 'short', limit: 0 });
  assert.deepEqual(calls, [
    ['chosen', 'terms', { mode: 'hybrid', type: 'files', limit: 50 }],
    ['saved', 'normal', { mode: 'auto', type: 'all', limit: 15 }],
    ['saved', 'short', { mode: 'auto', type: 'all', limit: 1 }],
  ]);
  assert.equal((await post({ projectId: 5, query: 'terms' })).status, 400);
  assert.equal((await post({ rootPath: 'path', query: ' ' })).status, 400);
  assert.equal((await post({ rootPath: 'path', query: 'x', mode: 'other' })).status, 400);
  const failed = await post({ projectId: 1, query: 'unavailable' });
  assert.equal(failed.status, 500);
  assert.deepEqual(await failed.json(), { error: 'index unavailable', results: [] });
});

test('closing a dashboard waits for active searches and leaves other servers available', async () => {
  const server = new DashboardModelSessions(),
    other = new DashboardModelSessions();
  let finish!: () => void;
  const pending = server.use(
    () =>
      new Promise<void>((resolve) => {
        finish = resolve;
      }),
  );
  const closing = server.close();
  await assert.rejects(
    server.use(async () => 'late'),
    /closed/,
  );
  assert.equal(await other.use(async () => 'running'), 'running');
  let closed = false;
  void closing.then(() => {
    closed = true;
  });
  await Promise.resolve();
  assert.equal(closed, false);
  finish();
  await Promise.all([pending, closing, other.close()]);
  assert.equal(closed, true);
});

test('Explorer applies history bounds and rejects malformed query parameters before reading storage', async () => {
  const queries: number[][] = [];
  const app = exploreRoutes(
    new BrowseExploreRuns({
      list(projectId, limit) {
        queries.push([projectId, limit]);
        return [];
      },
      find() {
        return undefined;
      },
    }),
  );
  for (const tail of ['', '&limit=500', '&limit=0']) {
    assert.deepEqual(await (await app.request('/explore/runs?projectId=2' + tail)).json(), { runs: [] });
  }
  assert.deepEqual(queries, [
    [2, 50],
    [2, 200],
    [2, 1],
  ]);
  for (const path of [
    '/explore/runs',
    '/explore/runs?projectId=a',
    '/explore/runs?projectId=2&limit=x',
    '/explore/runs/nope',
  ])
    assert.equal((await app.request(path)).status, 400);
  assert.equal((await app.request('/explore/runs/42')).status, 404);
  assert.equal(queries.length, 3);
});
