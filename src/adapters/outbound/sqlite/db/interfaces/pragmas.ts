/**
 * Shared SQLite tuning pragmas for the index DB and the sqlite-vec store.
 *
 * Defaults live IN CODE (env vars are operator overrides only):
 *  - busy_timeout 5000 — index.db is opened by several connections (server,
 *    dbWriter worker, a concurrent CLI). Under WAL, writer-vs-writer contention
 *    raises SQLITE_BUSY immediately without a timeout; 5s turns an error into
 *    a short wait. Transactions here are all short-lived.
 *  - temp_store MEMORY — temp b-trees (ORDER BY / GROUP BY / FTS merges) stay
 *    in RAM instead of temp files, which on Windows also dodges Defender
 *    scanning. Indexer queries are small and paginated, so the RAM cost is
 *    negligible.
 *  - mmap_size 256MB — reads go through memory-mapped pages instead of
 *    read() + copy. NOTE: touched mapped pages count toward apparent RSS but
 *    are reclaimable page cache — compare memory metrics only across equal
 *    configs. `MCP_SQLITE_MMAP_MB=0` disables.
 */

export interface PragmaRunner {
  pragma(sql: string): unknown;
}

export interface TuningPragmaOptions {
  busyTimeoutMs?: number;
  mmapBytes?: number;
}
