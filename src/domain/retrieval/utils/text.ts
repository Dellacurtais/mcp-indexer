import { createHash } from 'node:crypto';
import { stops } from '../constants/text.js';
export const digest = (value: string): string => createHash('sha256').update(value).digest('hex');
export function terms(query: string): string[] {
  const words =
    query
      .normalize('NFKC')
      .toLowerCase()
      .match(/[\p{L}\p{N}_]+/gu) ?? [];
  return [...new Set(words)].filter((word) => !stops.has(word)).slice(0, 32);
}
export function ftsQuery(query: string, join: 'AND' | 'OR' = 'OR'): string {
  return terms(query)
    .map((word) => '"' + word + '"')
    .join(' ' + join + ' ');
}
export function bounded(value: unknown, fallback: number, max: number, min = 1): number {
  const n = Number(value ?? fallback);
  if (!Number.isSafeInteger(n) || n < min) throw new Error('Invalid numeric argument');
  return Math.min(n, max);
}
