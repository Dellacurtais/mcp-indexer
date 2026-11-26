import type DatabaseConstructor from 'better-sqlite3';
import { createRequire } from 'node:module';
export const loadNativeModule = createRequire(import.meta.url);
export const SqliteDatabase = loadNativeModule('better-sqlite3') as typeof DatabaseConstructor;
