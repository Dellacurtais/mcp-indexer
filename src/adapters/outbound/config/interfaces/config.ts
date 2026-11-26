export interface McpHttpConfig {
  enabled: boolean;
  path: string;
  stateful: boolean;
  corsOrigins: string[];
}

export interface McpAuthConfig {
  enabled: boolean;
  rateLimitPerMin: number;
}

export interface McpOAuthConfig {
  enabled: boolean;
  issuer: string;
  jwtSecret: string;
  accessTtlSec: number;
  refreshTtlSec: number;
  allowDcr: boolean;
}

/**
 * Indexer profile — controls how aggressive the auto-mapper is.
 *
 *   `aggressive` — `on_demand` files (tests, docs, migrations, fixtures)
 *                  skip embeddings entirely. They still go into FTS via
 *                  symbols + summary, but consume zero embedding tokens.
 *   `balanced`   — every non-excluded file gets the full pipeline
 *                  (default; matches pre-mapper behavior for safety).
 *   `conservative` — same as balanced, reserved for future opt-out
 *                  hooks (e.g. embedding all symbols regardless of size).
 */
export type IndexProfile = 'aggressive' | 'balanced' | 'conservative';

export interface FeatureFlags {
  /**
   * Master switch for the Design System module (UI tab, /api/design-system
   * routes, and the design-system tool group registered in the coder).
   * Default ON. Set `DESIGN_SYSTEM_ENABLED=false` to fully disable.
   */
  designSystemEnabled: boolean;
}

export interface IndexerConfig {
  dbPath: string;
  concurrency: number;
  maxFileSize: number;
  ignorePatterns: string[];
  budget?: number;
  /** Mapper aggressiveness (default: balanced). */
  indexProfile?: IndexProfile;
  features: FeatureFlags;
  dashboard: {
    port: number;
    host: string;
  };
  mcp: {
    http: McpHttpConfig;
    auth: McpAuthConfig;
    oauth: McpOAuthConfig;
  };
}

/**
 * Tiered-hybrid per-project DB split flags (plan §10). All OFF by default, so a
 * fresh build behaves exactly as today. Each phase is independently gated and
 * reversible by flipping its flag.
 */
export interface ProjectDbFlags {
  /** Master switch. When false, every other flag is forced off. */
  enabled: boolean;
  /** P1 — new projects write their index/session data to their own DB. */
  newProjects: boolean;
  /** P2 — lazily backfill a project's INDEX tables into its own DB on open. */
  splitIndex: boolean;
  /** P3 — extend the lazy backfill to session-runtime + scope tables. */
  splitSessions: boolean;
  /**
   * P2b — flip the app's INDEX reads/writes to the per-project DB for migrated
   * projects. SEPARATE from `splitIndex` (which only copies+verifies): routing
   * requires threading projectId through every bare-id caller + the full
   * semantic pipeline, so it ships dark until that's complete + verified.
   * With this OFF, the engine still produces verified project DBs but the app
   * keeps reading/writing central (no behavior change, no bare-id breakage).
   */
  route: boolean;
  /** P4 — split per-project vectors.db. */
  vectors: boolean;
  /** P5 — cross-project reads go through ATTACH/rollups. */
  crossRead: boolean;
  /**
   * C2 — trim the per-project DB to project-only tables (drop the ~93 central
   * tables it inherits from the full schema, recreate the few project tables
   * that carry a cross-DB FK without it). Defaults ON when the split is enabled
   * (kill-switch MCP_PROJECT_DB_TRIM=0). Touches ONLY per-project DBs; central
   * is never trimmed. Reversible: drop the project DB + re-split.
   */
  trim: boolean;
  /** Eagerly run all pending backfills at boot instead of on first open. */
  eagerMigrate: boolean;
  /** Force the central-dir fallback for every project DB (tests/read-only roots). */
  fallbackAll: boolean;
  /** When to delete a project's rows from the central DB after a verified split. */
  purgeMode: 'defer' | 'immediate';
  /** Max concurrently-open project DB handles per pool. */
  maxOpen: number;
  /** Idle TTL before a pooled project handle is checkpointed + closed (ms). */
  idleMs: number;
}
