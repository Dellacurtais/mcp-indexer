export interface ProjectDbLocation {
  /** Directory holding the project DB files (project's `.mcp-indexer/` or fallback). */
  dir: string;
  dbPath: string;
  vectorsPath: string;
  /** True when stored under the central data dir instead of the project root. */
  isFallback: boolean;
}

export interface ResolveOpts {
  /** Force the central-dir fallback (tests, read-only roots). */
  forceFallback?: boolean;
  env?: NodeJS.ProcessEnv;
}
