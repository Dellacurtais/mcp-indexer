import { existsSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import type { IndexerConfig } from './interfaces/config.js';

import { DEFAULT_CONFIG, DEFAULT_DATA_DIR } from './constants/defaults.js';
export type {
  FeatureFlags,
  IndexerConfig,
  IndexProfile,
  McpAuthConfig,
  McpHttpConfig,
  McpOAuthConfig,
  ProjectDbFlags,
} from './interfaces/config.js';
export { mcpDataDir, projectDbFlags } from './utils/environment.js';
function applyEnvOverrides(config: IndexerConfig): void {
  // Feature flags
  if (process.env.DESIGN_SYSTEM_ENABLED !== undefined) {
    config.features.designSystemEnabled = process.env.DESIGN_SYSTEM_ENABLED !== 'false';
  }

  if (process.env.MCP_INDEX_DB) {
    config.dbPath = process.env.MCP_INDEX_DB;
  }
  if (process.env.MCP_INDEX_PORT) {
    config.dashboard.port = parseInt(process.env.MCP_INDEX_PORT, 10);
  }
  if (process.env.MCP_INDEX_CONCURRENCY) {
    config.concurrency = parseInt(process.env.MCP_INDEX_CONCURRENCY, 10);
  }
  if (process.env.MCP_INDEX_BUDGET) {
    config.budget = parseFloat(process.env.MCP_INDEX_BUDGET);
  }

  // MCP HTTP
  if (process.env.MCP_HTTP_ENABLED) {
    config.mcp.http.enabled = process.env.MCP_HTTP_ENABLED === 'true';
  }
  if (process.env.MCP_HTTP_PATH) {
    config.mcp.http.path = process.env.MCP_HTTP_PATH;
  }
  if (process.env.MCP_HTTP_STATEFUL) {
    config.mcp.http.stateful = process.env.MCP_HTTP_STATEFUL === 'true';
  }
  if (process.env.MCP_HTTP_CORS_ORIGINS) {
    config.mcp.http.corsOrigins = process.env.MCP_HTTP_CORS_ORIGINS.split(',')
      .map((s) => s.trim())
      .filter(Boolean);
  }

  // MCP auth (API tokens)
  if (process.env.MCP_AUTH_ENABLED) {
    config.mcp.auth.enabled = process.env.MCP_AUTH_ENABLED === 'true';
  }
  if (process.env.MCP_AUTH_RATE_LIMIT) {
    config.mcp.auth.rateLimitPerMin = parseInt(process.env.MCP_AUTH_RATE_LIMIT, 10);
  }

  // MCP OAuth
  if (process.env.MCP_OAUTH_ENABLED) {
    config.mcp.oauth.enabled = process.env.MCP_OAUTH_ENABLED === 'true';
  }
  if (process.env.MCP_OAUTH_ISSUER) {
    config.mcp.oauth.issuer = process.env.MCP_OAUTH_ISSUER;
  }
  if (process.env.MCP_OAUTH_JWT_SECRET) {
    config.mcp.oauth.jwtSecret = process.env.MCP_OAUTH_JWT_SECRET;
  }
  if (process.env.MCP_OAUTH_ACCESS_TTL) {
    config.mcp.oauth.accessTtlSec = parseInt(process.env.MCP_OAUTH_ACCESS_TTL, 10);
  }
  if (process.env.MCP_OAUTH_REFRESH_TTL) {
    config.mcp.oauth.refreshTtlSec = parseInt(process.env.MCP_OAUTH_REFRESH_TTL, 10);
  }
  if (process.env.MCP_OAUTH_ALLOW_DCR) {
    config.mcp.oauth.allowDcr = process.env.MCP_OAUTH_ALLOW_DCR === 'true';
  }
}

export function ensureDataDir(): string {
  const dataDir = DEFAULT_DATA_DIR;
  if (!existsSync(dataDir)) {
    mkdirSync(dataDir, { recursive: true });
  }
  return dataDir;
}

export function loadConfig(cliOverrides?: Partial<IndexerConfig>): IndexerConfig {
  const config: IndexerConfig = structuredClone(DEFAULT_CONFIG);

  applyEnvOverrides(config);

  if (cliOverrides) {
    Object.assign(config, cliOverrides);
  }

  // Ensure data directory exists
  const dbDir = resolve(config.dbPath, '..');
  if (!existsSync(dbDir)) {
    mkdirSync(dbDir, { recursive: true });
  }

  return config;
}
