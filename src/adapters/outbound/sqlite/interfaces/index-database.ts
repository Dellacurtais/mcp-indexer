import type { CodeIndexDB } from '../db.js';

export type WithIndexDatabase = <T>(read: (db: CodeIndexDB) => T) => T;
