import assert from 'node:assert/strict';
import test from 'node:test';
import { randomUUID } from 'node:crypto';
import { indexingRoutes } from '../../src/adapters/inbound/dashboard/routes/indexing.js';
import { ProjectIndexRuns } from '../../src/application/indexing/project-index-runs.js';
import type { IndexListener, IndexProcess } from '../../src/application/ports/interfaces/project-indexing.js';

function fixture(indexer: IndexProcess) {
  const projects = {
    find(id: number) {
      return id === 1 ? { id, name: 'sample', root_path: 'sample' } : undefined;
    },
  };
  const runs = new ProjectIndexRuns(projects, indexer, randomUUID);
  const api = indexingRoutes(runs);
  return {
    runs,
    start: () => api.request('/1/index', { method: 'POST', body: JSON.stringify({ noEmbeddings: true }) }),
    stream: (id: string, signal?: AbortSignal) => api.request('/1/index/stream?runId=' + id, { signal }),
    api,
  };
}

test('a disconnected dashboard releases the project on completion and late subscribers see the final event', async () => {
  let send!: IndexListener;
  const app = fixture({
    start(root, noEmbeddings, publish) {
      assert.equal(root, 'sample');
      assert.equal(noEmbeddings, true);
      send = publish;
    },
  });
  const { runId } = await (await app.start()).json();
  assert.ok(runId);
  assert.equal((await app.start()).status, 409);
  const first = new AbortController();
  const response = await app.stream(runId, first.signal);
  assert.equal(response.headers.get('content-type'), 'text/event-stream');
  send({ type: 'log', line: 'indexing sample' });
  first.abort();
  assert.match(await response.text(), /indexing sample/);
  const oldProcess = send;
  send({ type: 'done', ok: true, code: 0, message: 'complete' });
  const { runId: next } = await (await app.start()).json();
  assert.notEqual(next, runId);
  oldProcess({ type: 'done', ok: false, code: 1, message: 'duplicate exit' });
  assert.equal((await app.start()).status, 409);
  const late = await (await app.stream(runId)).text();
  assert.match(late, /indexing sample/);
  assert.match(late, /complete/);
  assert.doesNotMatch(late, /duplicate exit/);
  assert.equal((await app.api.request('/2/index/stream?runId=' + runId)).status, 404);
  assert.equal((await app.api.request('/2/index', { method: 'POST' })).status, 404);
  send({ type: 'done', ok: true, code: 0, message: 'done' });
});

test('two subscribers can independently follow and cancel a run', async () => {
  let send!: IndexListener;
  const app = fixture({
    start: (_root, _noEmbeddings, publish) => {
      send = publish;
    },
  });
  const { runId } = await (await app.start()).json();
  const first = (await app.stream(runId)).body!.getReader();
  const second = (await app.stream(runId)).text();
  send({ type: 'progress', phase: 'embedding', current: 1, total: 2 });
  assert.match(new TextDecoder().decode((await first.read()).value), /embedding/);
  await first.cancel();
  send({ type: 'done', ok: false, code: 1, message: 'failed' });
  assert.match(await second, /embedding[\s\S]+failed/);
});

test('a failed launch releases its reservation and completed history stays bounded', () => {
  let calls = 0;
  const app = fixture({
    start(_root, _noEmbeddings, publish) {
      if (++calls === 1) throw Error('failed spawn');
      for (let i = 0; i < 70; i++) publish({ type: 'log', line: 'line ' + i });
      publish({ type: 'done', ok: true, code: 0, message: 'done' });
    },
  });
  assert.throws(() => app.runs.start(1, false), /failed spawn/);
  const next = app.runs.start(1, false);
  assert.ok(next.status === 'started');
  const seen: string[] = [];
  app.runs
    .events(1, next.runId)!
    .subscribe((event) => seen.push(event.type === 'log' ? event.line : event.type));
  assert.equal(seen.length, 64);
  assert.equal(seen[0], 'line 7');
  assert.equal(seen.at(-1), 'done');
});
