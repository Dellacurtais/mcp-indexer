import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { packageRoot } from '../../../../../bootstrap/utils/package-root.js';

export function cliCommand(): { executable: string; args: string[] } {
  const entry = join(packageRoot(import.meta.url), 'dist', 'cli', 'index.js');
  return existsSync(entry)
    ? { executable: process.execPath, args: [entry] }
    : { executable: 'code-context', args: [] };
}
