import { spawn } from 'node:child_process';
import { startDashboardServer } from '../../dashboard/server.js';
import type { UiOpts } from './interfaces/ui.js';

/** Open a URL in the OS default browser (best-effort; never throws). */
function openBrowser(url: string): void {
  const cmd =
    process.platform === 'win32'
      ? { exe: 'cmd', args: ['/c', 'start', '', url] }
      : process.platform === 'darwin'
        ? { exe: 'open', args: [url] }
        : { exe: 'xdg-open', args: [url] };
  try {
    spawn(cmd.exe, cmd.args, { detached: true, stdio: 'ignore' }).unref();
  } catch {
    /* ignore — user can click the printed URL */
  }
}

export async function runUi(opts: UiOpts): Promise<void> {
  const port = opts.port ?? Number(process.env.MCP_INDEX_PORT ?? '7333');
  const { url } = await startDashboardServer({ port });
  if (opts.open !== false) openBrowser(url);

  // Stay alive until SIGINT/SIGTERM.
  const shutdown = (): void => {
    process.stderr.write('\n[code-context] dashboard stopped.\n');
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
  await new Promise<never>(() => {});
}
export type { UiOpts } from './interfaces/ui.js';
