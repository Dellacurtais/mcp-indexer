import assert from 'node:assert/strict';
import { execFile, spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { TestContext } from 'node:test';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { chromium, type Page } from 'playwright-core';
import { CodeIndexDB } from '../../src/adapters/outbound/sqlite/db.js';
import { fixture, httpFixture } from '../../scripts/support/rag-fixture.mjs';

export async function startDashboardBrowser(cleanup: Array<() => void | Promise<void>>) {
  const hooks = { after: (fn: () => void | Promise<void>) => cleanup.unshift(fn) };
  const workspace = fixture(hooks);
  const embeddings = await httpFixture(hooks);
  const env: NodeJS.ProcessEnv = {};
  for (const key of ['PATH', 'SystemRoot', 'ComSpec', 'TEMP', 'TMP', 'TMPDIR', 'LANG'])
    if (process.env[key]) env[key] = process.env[key];
  env.MCP_INDEX_DB = workspace.env.MCP_INDEX_DB;
  env.MCP_DATA_DIR = workspace.env.MCP_DATA_DIR;
  env.HF_HUB_OFFLINE = '1';
  env.AWS_EC2_METADATA_DISABLED = 'true';
  const cli =
    process.env.DASHBOARD_TEST_CLI ?? fileURLToPath(new URL('../../dist/cli/index.js', import.meta.url));
  const execute = promisify(execFile);
  const runCli = (...args: string[]) =>
    execute(process.execPath, [cli, ...args], {
      cwd: workspace.root,
      env,
      timeout: 60000,
      windowsHide: true,
    });
  const settings = join(env.MCP_DATA_DIR!, '.env');
  writeFileSync(settings, 'AWS_SECRET_ACCESS_KEY=fixture-secret\nAWS_SESSION_TOKEN=fixture-session\n');
  writeFileSync(
    join(workspace.docs, 'guia.md'),
    '# Manual\n\n## Restaurar cache\n\nrestoreCache recupera as entradas do cache local.\n',
  );
  const newProject = join(workspace.root, 'Frontend & docs');
  mkdirSync(newProject);
  writeFileSync(join(newProject, 'panel.ts'), 'export function openPanel() { return true; }\n');
  await runCli('index', workspace.repo, '--no-embeddings');
  const db = new CodeIndexDB(env.MCP_INDEX_DB!);
  try {
    const project = db.listProjects().find((p: { name: string }) => p.name === 'sample');
    assert.ok(project);
    db.insertExploreRun({
      projectId: project.id,
      task: 'Investigar <cache> & relatório',
      model: 'fixture-explorer',
      status: 'done',
      stopReason: 'complete',
      durationMs: 1250,
      toolCalls: 1,
      inputTokens: 1250,
      outputTokens: 18,
      cachedInputTokens: 500,
      costUsd: 0.0025,
      report: 'Primeira linha\nSegunda linha',
      trail: [
        {
          name: 'search',
          args: { query: 'restoreCache' },
          ms: 12,
          ok: true,
          outputBytes: 55,
          snippet: 'cache.ts:2',
        },
      ],
    });
  } finally {
    db.close();
  }

  const server = spawn(process.execPath, [cli, 'ui', '--port', '0', '--no-open'], {
    cwd: workspace.root,
    env,
    windowsHide: true,
    stdio: ['ignore', 'ignore', 'pipe'],
  });
  cleanup.unshift(async () => {
    if (server.exitCode !== null || server.signalCode !== null) return;
    const stopped = once(server, 'exit');
    server.kill();
    await stopped;
  });
  const url = await new Promise<string>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Dashboard did not start')), 20000);
    let output = '';
    server.stderr.on('data', (chunk) => {
      output += chunk.toString();
      const address = output.match(/dashboard: (http:\/\/127\.0\.0\.1:\d+)/);
      if (address) {
        clearTimeout(timer);
        resolve(address[1]);
      }
    });
    server.once('error', (error) => {
      clearTimeout(timer);
      reject(error);
    });
    server.once('exit', (code) => {
      clearTimeout(timer);
      reject(new Error('Dashboard exited: ' + code + '\n' + output));
    });
  });
  const browser = await chromium.launch({ executablePath: process.env.DASHBOARD_CHROME_EXECUTABLE });
  cleanup.unshift(() => browser.close());
  return {
    url,
    workspace,
    newProject,
    settings,
    runCli,
    embeddingUrl: embeddings.url + '/embeddings',
    async page(t: TestContext): Promise<Page> {
      const context = await browser.newContext();
      const page = await context.newPage();
      page.setDefaultTimeout(10000);
      const failures: string[] = [];
      page.on('pageerror', (error) => failures.push(error.message));
      page.on('response', (response) => {
        if (response.request().resourceType() === 'script' && !response.ok())
          failures.push(response.status() + ' ' + response.url());
      });
      t.after(async () => {
        await context.close();
        assert.deepEqual(failures, []);
      });
      return page;
    },
  };
}
