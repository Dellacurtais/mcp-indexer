import type { ToolOutputCapLevel } from '../interfaces/output-caps.js';

export const TOOL_OUTPUT_CAP_LEVELS: readonly ToolOutputCapLevel[] = [
  'economic',
  'medium',
  'high',
  'extra',
  'max',
  'ultra',
] as const;

/** Multipliers for the finite, sub-ceiling levels (applied to each site's base). */
export const MULTIPLIER: Record<'economic' | 'medium' | 'high' | 'extra', number> = {
  economic: 1,
  medium: 2,
  high: 4,
  extra: 6,
};

/** `ultra` = this × the site's unrestricted ceiling (≈4 MB on the main runner). */
export const ULTRA_CEILING_MULT = 4;
