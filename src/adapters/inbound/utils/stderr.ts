export function log(message: string): void {
  process.stderr.write(`[code-context] ${message}\n`);
}
