import { numEnv } from '../utils/db.js';

export const STATS_CACHE_TTL_MS = numEnv('MCP_DB_STATS_CACHE_MS', 2000);

export const LIST_CACHE_TTL_MS = numEnv('MCP_DB_LIST_CACHE_MS', 3000);
