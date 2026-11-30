import test from 'node:test';
import assert from 'node:assert/strict';
import { IndexWorkspace } from '../../dist/application/indexing/index-workspace.js';
import { ProjectRefreshes } from '../../dist/application/indexing/project-refreshes.js';
import { RequestReindex } from '../../dist/application/indexing/request-reindex.js';
import { ProjectIndexRuns } from '../../dist/application/indexing/project-index-runs.js';

const observer = { started() {}, embedded() {}, indexed() {}, watching() {} };
test('foreground indexing closes its workspace on a failed refresh or watcher shutdown', async () => {
  const failure = new Error('index failed');
  const cleanup = [];
  const open = (refresh) => ({
    root: '/sample',
    name: 'sample',
    refresh,
    watch() {
      return {
        async stopAll() {
          cleanup.push('watcher');
          throw failure;
        },
      };
    },
    async close() {
      cleanup.push('workspace');
    },
  });
  const broken = new IndexWorkspace(() =>
    open(async () => {
      throw failure;
    }),
  );
  await assert.rejects(broken.execute('/sample', {}, observer), failure);
  const stop = new AbortController();
  const watching = new IndexWorkspace(() => open(async () => ({ files: 2, semantic: null })));
  await assert.rejects(
    watching.execute('/sample', { signal: stop.signal }, { ...observer, watching: () => stop.abort() }),
    failure,
  );
  assert.deepEqual(cleanup, ['workspace', 'watcher', 'workspace']);
});

test('manual reindex shares project runs and retries after an indexing failure', () => {
  const project = { id: 2, name: 'sample', root_path: '/sample' };
  let publish,
    count = 0;
  const runs = new ProjectIndexRuns(
    { find: (id) => (id === 2 ? project : undefined) },
    {
      start(_root, noEmbeddings, send) {
        assert.ok(noEmbeddings);
        publish = send;
        count++;
      },
    },
    () => String(count),
  );
  const request = new RequestReindex(
    project,
    {
      register: (path) => {
        assert.equal(path, '/sample');
        return { project };
      },
      countFiles: () => 3,
    },
    runs,
    true,
  );
  assert.equal(request.start('/sample').status, 'started');
  assert.equal(request.start(undefined, 'sample').status, 'busy');
  assert.equal(count, 1);
  publish({ type: 'done', ok: false, code: null, message: 'failed' });
  assert.equal(request.start(undefined, '/sample').status, 'started');
  assert.throws(() => request.start(undefined, 'other'), /not found/);
});

test('watcher changes queue behind a manual refresh and closing drains pending writes', async () => {
  const calls = [];
  let finish;
  const queue = new ProjectRefreshes(async (id, root) => {
    calls.push(root);
    if (root === 'first')
      await new Promise((r) => {
        finish = r;
      });
    if (root === 'broken') throw Error('fixture failure');
    return { files: id, semantic: null };
  });
  const one = queue.refresh(1, 'first', false);
  const failed = queue.refresh(1, 'broken', false);
  const retry = queue.refresh(1, 'edited', false);
  const closing = queue.close();
  await Promise.resolve();
  assert.deepEqual(calls, ['first']);
  finish();
  await one;
  await assert.rejects(failed, /fixture failure/);
  assert.equal((await retry).files, 1);
  await closing;
  assert.deepEqual(calls, ['first', 'broken', 'edited']);
  await assert.rejects(queue.refresh(1, 'late', false), /closing/);
});
