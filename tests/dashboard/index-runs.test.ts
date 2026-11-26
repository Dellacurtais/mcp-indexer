import assert from 'node:assert/strict';
import test from 'node:test';
import type { IndexListener } from '../../src/adapters/inbound/dashboard/indexing/interfaces/index-process.js';
import { ProjectIndexRuns } from '../../src/adapters/inbound/dashboard/indexing/project-index-runs.js';

test('a disconnected dashboard releases the project on completion and late subscribers see the final event', async () => {
  let send!: IndexListener;
  const runs = new ProjectIndexRuns({
    start: (_root, _noEmbeddings, publish) => {
      send = publish;
    },
  });
  const id = runs.start(1, 'sample', true)!;
  assert.ok(id);
  assert.equal(runs.start(1, 'sample', true), undefined);
  const first = new AbortController();
  const response = runs.stream(1, id, first.signal)!;
  send({ type: 'log', line: 'indexing sample' });
  first.abort();
  assert.match(await response.text(), /indexing sample/);
  const oldProcess = send;
  send({ type: 'done', ok: true, code: 0, message: 'complete' });
  const next = runs.start(1, 'sample', true)!;
  assert.ok(next);
  assert.notEqual(next, id);
  oldProcess({ type: 'done', ok: false, code: 1, message: 'duplicate exit' });
  assert.equal(runs.start(1, 'sample', true), undefined);
  const late = await runs.stream(1, id, new AbortController().signal)!.text();
  assert.match(late, /indexing sample/);
  assert.match(late, /complete/);
  assert.doesNotMatch(late, /duplicate exit/);
  assert.equal(runs.stream(2, id, new AbortController().signal), undefined);
  send({ type: 'done', ok: true, code: 0, message: 'done' });
});

test('two subscribers can independently follow and cancel a run', async () => {
  let send!: IndexListener;
  const runs = new ProjectIndexRuns({
    start: (_root, _noEmbeddings, publish) => {
      send = publish;
    },
  });
  const id = runs.start(2, 'sample', true)!;
  const signal = new AbortController().signal;
  const first = runs.stream(2, id, signal)!.body!.getReader();
  const second = runs.stream(2, id, signal)!.text();
  send({ type: 'progress', phase: 'embedding', current: 1, total: 2 });
  assert.match(new TextDecoder().decode((await first.read()).value), /embedding/);
  await first.cancel();
  send({ type: 'done', ok: false, code: 1, message: 'failed' });
  assert.match(await second, /embedding[\s\S]+failed/);
});
