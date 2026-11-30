import test from 'node:test';
import assert from 'node:assert/strict';
import { ExploreProject } from '../../dist/application/explorer/explore-project.js';
import { CodeIndexDB } from '../../dist/adapters/outbound/sqlite/db.js';
import { SqliteExplorationJournal } from '../../dist/adapters/outbound/sqlite/exploration-journal.js';

test('the Explorer records a completed job and its cost, then consumes the report once', async (t) => {
  const db = new CodeIndexDB(':memory:');
  const project = db.createProject('example', '/example');
  let finish, started;
  const ready = new Promise((resolve) => {
    started = resolve;
  });
  const provider = {
    name: 'mock',
    model: 'test',
    price: () => ({ inPerMTok: 1, outPerMTok: 2 }),
    async chat() {
      started();
      await new Promise((resolve) => {
        finish = resolve;
      });
      return { text: 'fixture report', usage: { inputTokens: 50, outputTokens: 10 }, finishReason: 'stop' };
    },
  };
  const explore = new ExploreProject(
    () => ({ provider }),
    () => new Map(),
    new SqliteExplorationJournal(db),
    10,
    () => {},
  );
  t.after(async () => {
    finish?.();
    await explore.close();
    db.close();
  });
  const work = explore.start(project.id, project.name, 'find the entry point', 'src');
  await ready;
  const progress = await work;
  assert.equal(progress.status, 'running');
  finish();
  const completed = await explore.poll(progress.id);
  assert.equal(completed.status, 'done');
  assert.equal(completed.report, 'fixture report');
  assert.equal((await explore.poll(progress.id)).status, 'missing');
  const [row] = db.listExploreRuns(project.id);
  assert.equal(db.getExploreRun(row.id).report, completed.report);
  assert.equal(row.task, 'find the entry point\n\nScope hint: src');
  assert.ok(Math.abs(row.cost_usd - 0.00007) < 1e-10);
  assert.equal(db.getCostSummary(project.id).total_cost_usd, row.cost_usd);
});
