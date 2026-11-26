import { loadConfig } from '../../../../outbound/config/config.js';
import { CodeIndexDB } from '../../../../outbound/sqlite/db.js';

export function projectDatabase(): CodeIndexDB {
  return new CodeIndexDB(loadConfig().dbPath);
}
