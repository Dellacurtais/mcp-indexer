import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import type { IndexListener, IndexProcess } from '../../../application/ports/interfaces/project-indexing.js';
import { cliCommand } from './utils/cli-command.js';
import { progressLine } from './utils/progress-line.js';

export class CliIndexProcess implements IndexProcess {
  constructor(private readonly packageDirectory: string) {}

  start(root: string, noEmbeddings: boolean, publish: IndexListener): void {
    const { executable, args } = cliCommand(this.packageDirectory);
    const child = spawn(executable, [...args, 'index', root, ...(noEmbeddings ? ['--no-embeddings'] : [])], {
      stdio: ['ignore', 'ignore', 'pipe'],
      windowsHide: true,
    });
    let lastLine = '';
    const lines = createInterface({ input: child.stderr, crlfDelay: Infinity });
    lines.on('line', (line: string) => {
      const event = progressLine(line);
      if (!event) return;
      if (event.type === 'log') lastLine = event.line;
      publish(event);
    });
    child.once('error', (error) =>
      publish({
        type: 'done',
        ok: false,
        code: null,
        message: 'failed to start indexing: ' + error.message,
      }),
    );
    child.once('close', (code) =>
      publish({
        type: 'done',
        ok: code === 0,
        code,
        message: code === 0 ? lastLine || 'indexing complete' : 'indexing failed (exit ' + code + ')',
      }),
    );
  }
}
