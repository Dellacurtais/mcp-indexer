import { homedir } from 'node:os';
import { join } from 'node:path';

export const CODESTUDIO_CATALOG = join(homedir(), '.mcp-code-indexer', 'index.db');
