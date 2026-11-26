export interface TerminalStart {
  cmd?: unknown;
  workdir?: unknown;
  tty?: unknown;
  yield_time_ms?: unknown;
  max_output_tokens?: unknown;
  cols?: unknown;
  rows?: unknown;
}
export interface TerminalWrite {
  session_id?: unknown;
  chars?: unknown;
  yield_time_ms?: unknown;
}
export interface TerminalActions {
  start(root: string, args: TerminalStart): Promise<string>;
  write(args: TerminalWrite): Promise<string>;
  list(): string;
}
