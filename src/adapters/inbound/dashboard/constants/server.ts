import { join } from 'node:path';
import { packageRoot } from '../../../../bootstrap/utils/package-root.js';

export const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
};

export const PUBLIC_DIR = join(packageRoot(import.meta.url), 'src/adapters/inbound/dashboard/public');
