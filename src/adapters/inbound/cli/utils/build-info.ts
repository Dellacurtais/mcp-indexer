import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { packageRoot } from '../../../../bootstrap/utils/package-root.js';
import type { BuildInfo } from '../interfaces/build-info.js';

export function printVersion(entry: string): void {
  const root = packageRoot(entry);
  const { version } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
  const path = join(root, 'dist', 'build-info.json');
  const stamp: BuildInfo | undefined = existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : undefined;
  const revision = stamp?.revision
    ? ' (' + [stamp.branch, stamp.revision + (stamp.dirty ? '-dirty' : '')].filter(Boolean).join(' ') + ')'
    : '';
  process.stdout.write('code-context ' + version + revision + '\n');
  if (stamp) process.stdout.write('  built: ' + stamp.built + '\n');
  process.stdout.write('  dist:  ' + fileURLToPath(entry) + '\n');
}
