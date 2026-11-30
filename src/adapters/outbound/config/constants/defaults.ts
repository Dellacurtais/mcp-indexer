import { join } from 'node:path';
import type { IndexerConfig } from '../interfaces/config.js';
import { mcpDataDir } from '../utils/environment.js';
export const DEFAULT_DATA_DIR = mcpDataDir();
export const DEFAULT_CONFIG: IndexerConfig = {
  dbPath: join(DEFAULT_DATA_DIR, 'index.db'),
  concurrency: 5,
  maxFileSize: 200,
  ignorePatterns: [],
  indexProfile: 'balanced',
  features: {
    designSystemEnabled: true,
  },
  dashboard: {
    port: 7333,
    host: '0.0.0.0',
  },
  mcp: {
    http: {
      enabled: false,
      path: '/mcp',
      stateful: false,
      corsOrigins: [],
    },
    auth: {
      enabled: false,
      rateLimitPerMin: 120,
    },
    oauth: {
      enabled: false,
      issuer: '',
      jwtSecret: '',
      accessTtlSec: 3600,
      refreshTtlSec: 30 * 24 * 3600,
      allowDcr: true,
    },
  },
};
