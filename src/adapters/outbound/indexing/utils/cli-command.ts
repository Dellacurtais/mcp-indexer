import { existsSync } from 'node:fs';
import { join } from 'node:path';

export function cliCommand(packageDir: string): { executable: string; args: string[] } {
  const entry = join(packageDir, 'dist', 'cli', 'index.js');
  return existsSync(entry)
    ? { executable: process.execPath, args: [entry] }
    : { executable: 'code-context', args: [] };
}
