import { MULTIPLIER, TOOL_OUTPUT_CAP_LEVELS, ULTRA_CEILING_MULT } from './constants/output-caps.js';
import type { ToolOutputCapLevel } from './interfaces/output-caps.js';
export { TOOL_OUTPUT_CAP_LEVELS } from './constants/output-caps.js';
export type { ToolOutputCapLevel } from './interfaces/output-caps.js';

/**
 * Resolve the effective cap for ONE site given the active level and that site's
 * own base + unrestricted-ceiling constants.
 *
 *   capFor('economic', 24_000, 1_000_000) === 24_000
 *   capFor('medium',   24_000, 1_000_000) === 48_000
 *   capFor('extra',    24_000, 1_000_000) === 144_000
 *   capFor('max',      24_000, 1_000_000) === 1_000_000   (ceiling)
 *   capFor('ultra',    24_000, 1_000_000) === 4_000_000   (4× ceiling)
 *   // monotonic clamp — a tiny base never lets a high mult exceed ceiling:
 *   capFor('extra',    200_000, 1_000_000) === 1_000_000  (6×=1.2M clamped)
 */
export function capFor(level: ToolOutputCapLevel, base: number, ceiling: number): number {
  if (level === 'ultra') return ceiling * ULTRA_CEILING_MULT;
  if (level === 'max') return ceiling;
  return Math.min(base * MULTIPLIER[level], ceiling);
}

/** Narrowing parser for the DB column / HTTP body. Unknown → null (caller defaults). */
export function parseToolOutputCapLevel(v: unknown): ToolOutputCapLevel | null {
  return typeof v === 'string' && (TOOL_OUTPUT_CAP_LEVELS as readonly string[]).includes(v)
    ? (v as ToolOutputCapLevel)
    : null;
}

/**
 * Legacy bridge: derive a level from the old boolean column when the new
 * `tool_output_cap_level` column is NULL. `1 → 'max'` reproduces the old
 * "unrestricted" behavior exactly; everything else → `'economic'`.
 */
export function levelFromLegacyBoolean(unrestricted: boolean | null | undefined): ToolOutputCapLevel {
  return unrestricted ? 'max' : 'economic';
}
