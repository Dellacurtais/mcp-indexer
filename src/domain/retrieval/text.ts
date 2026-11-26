import { createHash } from 'node:crypto';
export const digest = (value: string): string => createHash('sha256').update(value).digest('hex');
const stops = new Set('a an the do da de dos das para por como em no na o os as e um uma que is are how where what which does to of in for and the'.split(' '));
export function terms(query: string): string[] {
  const words = query.normalize('NFKC').toLowerCase().match(/[\p{L}\p{N}_]+/gu) ?? [];
  return [...new Set(words)].filter(word => !stops.has(word)).slice(0, 32);
}
export function ftsQuery(query: string, join: 'AND' | 'OR' = 'OR'): string {
  return terms(query).map(word => '"' + word + '"').join(' ' + join + ' ');
}
export function bounded(value: unknown, fallback: number, max: number, min = 1): number {
  const n = Number(value ?? fallback);
  if (!Number.isSafeInteger(n) || n < min) throw new Error('Invalid numeric argument');
  return Math.min(n, max);
}
