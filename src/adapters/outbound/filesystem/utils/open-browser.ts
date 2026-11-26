import { spawn } from 'node:child_process';
export function openBrowser(url: string): void {
  const cmd =
    process.platform === 'win32'
      ? { exe: 'cmd', args: ['/c', 'start', '', url] }
      : process.platform === 'darwin'
        ? { exe: 'open', args: [url] }
        : { exe: 'xdg-open', args: [url] };
  try {
    spawn(cmd.exe, cmd.args, { detached: true, stdio: 'ignore', windowsHide: true }).unref();
  } catch {
    /* ignore — user can click the printed URL */
  }
}
