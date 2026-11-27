import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { chmodSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { promisify } from 'node:util';
import { configRoutes } from '../../../src/adapters/inbound/dashboard/routes/config.js';
import { DotenvSettingsFile } from '../../../src/adapters/outbound/config/dotenv-settings-file.js';
import { ManageSettings } from '../../../src/application/configuration/manage-settings.js';
import type { BedrockDiagnostics } from '../../../src/application/ports/interfaces/provider-configuration.js';
import { temporaryDirectory } from './utils/temporary-directory.js';

test('settings routes mask managed secrets and preserve unmanaged assignments and comments on disk', async (t) => {
  const path = join(temporaryDirectory(t), '.env');
  const original =
    '# extension settings\r\nCUSTOM_TOKEN="private value"\r\nNOTES="one\r\nAWS_REGION=inside notes\r\nthree"\r\n';
  writeFileSync(
    path,
    original +
      'AWS_SECRET_ACCESS_KEY=stored\r\nAWS_REGION=old\r\nOPENAI_API_KEY=fixture-ai\r\nOPENROUTER_API_KEY=fixture-router\r\nANTHROPIC_API_KEY=fixture-claude\r\n',
  );
  if (process.platform !== 'win32') chmodSync(path, 0o640);
  const file = new DotenvSettingsFile(path, { AWS_SESSION_TOKEN: 'shell-only' });
  let invalidations = 0;
  const app = configRoutes(
    new ManageSettings(file, {
      invalidate() {
        invalidations++;
      },
    }),
    {
      models() {
        throw Error('unused');
      },
      test() {
        throw Error('unused');
      },
    } satisfies BedrockDiagnostics,
  );
  const request = (body: string) => app.request('/config', { method: 'POST', body });
  const read = await (await app.request('/config')).json();
  assert.deepEqual(read, {
    path,
    values: {
      AWS_SECRET_ACCESS_KEY: '<set>',
      AWS_SESSION_TOKEN: '<set>',
      AWS_REGION: 'old',
      OPENAI_API_KEY: '<set>',
      OPENROUTER_API_KEY: '<set>',
      ANTHROPIC_API_KEY: '<set>',
    },
  });
  const saved = await request(
    JSON.stringify({ AWS_REGION: 'new', AWS_SECRET_ACCESS_KEY: '<set>', CUSTOM_TOKEN: 'overwrite' }),
  );
  assert.equal(saved.status, 200);
  assert.equal((await saved.json()).values.AWS_REGION, 'new');
  if (process.platform !== 'win32') assert.equal(statSync(path).mode & 0o777, 0o640);
  const disk = readFileSync(path, 'utf8');
  assert.ok(disk.startsWith(original));
  assert.match(disk, /AWS_SECRET_ACCESS_KEY=stored/);
  assert.match(disk, /OPENAI_API_KEY=fixture-ai/);
  assert.doesNotMatch(disk, /shell-only/);
  assert.equal(invalidations, 1);
  await request(JSON.stringify({ AWS_SECRET_ACCESS_KEY: '' }));
  assert.equal((await (await app.request('/config')).json()).values.AWS_SECRET_ACCESS_KEY, undefined);
  for (const body of ['{broken', 'null', '[]', '{"AWS_REGION":15}'])
    assert.equal((await request(body)).status, 400);
  assert.equal(invalidations, 2);
});

test('independent processes merge simultaneous edits to the same dotenv file', async (t) => {
  const file = join(temporaryDirectory(t), '.env');
  const moduleUrl = new URL('../../../src/adapters/outbound/config/dotenv-settings-file.ts', import.meta.url)
    .href;
  const child =
    'import { DotenvSettingsFile } from ' +
    JSON.stringify(moduleUrl) +
    '; await new DotenvSettingsFile(process.argv[1], {}).update({ [process.argv[2]]: process.argv[3] });';
  const values = {
    AWS_REGION: 'us-east-1',
    AWS_ACCESS_KEY_ID: 'local-test',
    AWS_SESSION_TOKEN: 'space # hash',
    MCP_INDEX_BUDGET: '3',
  };
  const exec = promisify(execFile);
  await Promise.all(
    Object.entries(values).map(([key, value]) =>
      exec(process.execPath, ['--import', 'tsx', '--input-type=module', '-e', child, file, key, value], {
        windowsHide: true,
      }),
    ),
  );
  assert.deepEqual(new DotenvSettingsFile(file, {}).read().values, values);
});

test('direct Copilot status initializes an empty database and shell settings survive a fresh dashboard', async (t) => {
  const dir = temporaryDirectory(t);
  const path = join(dir, '.env');
  writeFileSync(path, 'AWS_SECRET_ACCESS_KEY=fixture-before-start\n');
  const server = new URL('../../../dist/adapters/inbound/dashboard/server.js', import.meta.url).href;
  const script = `import { buildDashboardApp } from ${JSON.stringify(server)};
    const app = buildDashboardApp();
    const status = await app.request('/api/copilot/status');
    const wasLoaded = process.env.AWS_SECRET_ACCESS_KEY === 'fixture-before-start';
    const deleted = await app.request('/api/config', {method:'POST', body:JSON.stringify({AWS_SECRET_ACCESS_KEY:''})});
    const reread = await app.request('/api/config');
    console.log(JSON.stringify([await status.json(),(await deleted.json()).values,(await reread.json()).values,wasLoaded,process.env.AWS_SECRET_ACCESS_KEY === undefined]));`;
  const env = {
    PATH: process.env.PATH,
    SystemRoot: process.env.SystemRoot,
    ComSpec: process.env.ComSpec,
    TEMP: process.env.TEMP,
    TMP: process.env.TMP,
    TMPDIR: process.env.TMPDIR,
    MCP_DATA_DIR: dir,
    MCP_INDEX_DB: join(dir, 'brand-new.db'),
    AWS_SESSION_TOKEN: 'fixture-shell',
  };
  // Run outside the checkout so its optional project .env cannot influence the fixture.
  const { stdout } = await promisify(execFile)(process.execPath, ['--input-type=module', '-e', script], {
    cwd: dir,
    env,
    windowsHide: true,
  });
  const [status, afterSave, afterRead, wasLoaded, removedFromSdkEnvironment] = JSON.parse(stdout);
  assert.equal(wasLoaded, true);
  assert.equal(removedFromSdkEnvironment, true);
  assert.deepEqual(status, { connected: false, login: null });
  assert.equal(afterSave.AWS_SECRET_ACCESS_KEY, undefined);
  assert.equal(afterRead.AWS_SECRET_ACCESS_KEY, undefined);
  assert.equal(afterRead.AWS_SESSION_TOKEN, '<set>');
  assert.doesNotMatch(readFileSync(path, 'utf8'), /fixture-shell/);
});
