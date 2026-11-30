export interface WatcherFileEvent {
  /** Absolute path as emitted by chokidar (backslashes on win32 — callers normalize). */
  path: string;
  /** add/change/addDir → upsert; unlink/unlinkDir → delete. Latest event per path wins. */
  kind: 'upsert' | 'delete';
  /** Directory event (addDir/unlinkDir) — consumed by the UI fs-events stream, not the indexer. */
  isDir?: boolean;
}

export interface WatcherEvents {
  onFileChanged(events: WatcherFileEvent[]): void | Promise<void>;
}

export interface WatcherOptions {
  rootPath: string;
  debounce: number;
  ignorePatterns?: string[];
}
