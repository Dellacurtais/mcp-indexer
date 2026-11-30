/**
 * Tool-output cap LEVEL → effective cap resolution.
 *
 * Replaces the legacy binary `unrestricted_tool_output` toggle with a 6-level
 * scale. One scalar is applied to each cap site's OWN base constant:
 *
 *   economic = 1× base   medium = 2×   high = 4×   extra = 6×
 *   max      = the site's unrestricted CEILING (legacy "unrestricted" value)
 *   ultra    = 4× that ceiling (bounded — NOT truly uncapped; auto-compaction
 *              still runs, and a hard ceiling prevents a single tool dump from
 *              overflowing the model context window mid-turn)
 *
 * Finite non-max levels are clamped to the ceiling so the curve is monotonic
 * and can never exceed `max`; `ultra` then sits a fixed 4× above it. Pure
 * module — no imports. Each call-site passes its own (base, ceiling) so the
 * math stays unit-agnostic (works for byte caps AND line caps like read_file).
 */
export type ToolOutputCapLevel = 'economic' | 'medium' | 'high' | 'extra' | 'max' | 'ultra';
