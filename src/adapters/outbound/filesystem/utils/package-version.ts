import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { PackageVersion, BuildInfo } from '../../../../application/ports/interfaces/build-info.js';
export function packageVersion(root: string, entry: string): PackageVersion {
  const { version } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
  const path = join(root, 'dist', 'build-info.json');
  const stamp: BuildInfo | undefined = existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : undefined;
  return { version, stamp, entry: fileURLToPath(entry) };
}
