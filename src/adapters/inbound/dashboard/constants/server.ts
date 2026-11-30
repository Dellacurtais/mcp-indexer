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

export const DASHBOARD_HOST = '127.0.0.1';
export const DEFAULT_DASHBOARD_PORT = 8333;
export const BROWSER_DIR = join(packageRoot(import.meta.url), 'dist/adapters/inbound/dashboard/browser');
export const BROWSER_PATH = '/browser/';
export const MODULE_PATH = /^(?:[a-z0-9_-]+\/)*[a-z0-9_-]+\.js$/i;
export const PUBLIC_PATH = /^(?:[a-z0-9_-]+\/)*[a-z0-9_-]+\.[a-z0-9]+$/i;
export const PUBLIC_DIR = join(packageRoot(import.meta.url), 'src/adapters/inbound/dashboard/public');
