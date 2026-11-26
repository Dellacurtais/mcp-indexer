import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

test('the CLI and MCP import boundaries include nested utilities, type imports and dynamic imports', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'code-context-boundaries-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const invalid = {
    'mcp/utils/loading.ts': 'export async function load(name: string) { return import(name); }',
    'cli/commands/search.ts': "import type {CodeIndexDB} from '../../../outbound/sqlite/db.js';",
    'mcp/tools/utils/grep.ts': "export const read=()=>import('node:fs/promises');",
    'cli/utils/process.ts': "export const spawn=()=>require('child_process');",
    'mcp/interfaces/terminal.ts':
      "export type Unwanted=typeof import('../../../../bootstrap/mcp/project-session.js');",
    'utils/leaked-database.ts': "export * from '../../outbound/sqlite/db.js';",
    'cli/commands/local-model.ts': "import { pipeline } from '@huggingface/transformers';",
    'mcp/tools/dashboard.ts': "export { startDashboardServer } from '../../dashboard/server.js';",
    'mcp/tools/internal.ts': "export * from '../../../../application/code/search-code.js';",
  };
  const valid = {
    'cli/commands/query.ts':
      "import {type ProjectSearchActions} from '../../../../application/ports/interfaces/project-search.js';",
    'mcp/tools/types.ts':
      "export type {CodeQueryOptions} from '../../../../application/ports/interfaces/code-corpus.js';",
  };
  for (const [name, source] of Object.entries({ ...invalid, ...valid })) {
    const path = join(root, 'src/adapters/inbound', name);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, source);
  }
  const script = fileURLToPath(new URL('../../scripts/check-architecture.mjs', import.meta.url));
  const result = spawnSync(process.execPath, [script], { cwd: root, encoding: 'utf8' });
  assert.equal(result.status, 1, result.stdout);
  for (const path of Object.keys(invalid)) assert.ok(result.stderr.includes(path), result.stderr);
  for (const path of Object.keys(valid)) assert.ok(!result.stderr.includes(path), result.stderr);
});
