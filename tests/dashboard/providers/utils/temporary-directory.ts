import { mkdtempSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import type { TestContext } from 'node:test';

export function temporaryDirectory(t: TestContext): string {
  const parent = realpathSync(tmpdir());
  const root = mkdtempSync(join(parent, 'dashboard-providers-'));
  t.after(() => {
    if (dirname(realpathSync(root)) !== parent) throw new Error('Unexpected temporary directory.');
    rmSync(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  });
  return root;
}
