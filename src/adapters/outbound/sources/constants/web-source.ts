import { createRequire } from 'node:module';
import type { RobotsParser } from '../interfaces/robots-policy.js';

export const robotsParser = createRequire(import.meta.url)('robots-parser') as RobotsParser;
export const CRAWLER_AGENT = 'CodeContextIndexer';
export const MAX_RESPONSE_BYTES = 20 * 1024 * 1024;
export const MAX_REDIRECTS = 5;
export const FETCH_TIMEOUT_MS = 20000;
