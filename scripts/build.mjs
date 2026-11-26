import { existsSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';

const root = new URL('../', import.meta.url);
const dist = fileURLToPath(new URL('dist/', root));
rmSync(dist, { recursive: true, force: true });
const require = createRequire(import.meta.url);
const compiler = require.resolve('typescript/bin/tsc');
const result = spawnSync(process.execPath, [compiler], { cwd: fileURLToPath(root), stdio: 'inherit' });
if (result.error) throw result.error;
process.exitCode = result.status ?? 1;

if (result.status === 0) {
  const metadata = { built: new Date().toISOString() };
  if (existsSync(new URL('.git', root))) {
    const git = (...args) => spawnSync('git', args, { cwd: fileURLToPath(root), encoding: 'utf8' });
    const head = git('rev-parse', '--short', 'HEAD');
    if (head.status === 0) {
      metadata.revision = head.stdout.trim();
      metadata.branch = git('rev-parse', '--abbrev-ref', 'HEAD').stdout.trim();
      metadata.dirty = Boolean(git('status', '--porcelain', '--untracked-files=normal').stdout.trim());
    }
  }
  writeFileSync(new URL('dist/build-info.json', root), JSON.stringify(metadata, null, 2) + '\n');
}
