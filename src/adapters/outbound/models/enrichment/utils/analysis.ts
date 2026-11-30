import type { FileLayer } from '../../../../../domain/code/interfaces/index.js';
import { LAYERS } from '../constants/analysis.js';

export function normalizeLayer(s: unknown): string {
  return typeof s === 'string' && LAYERS.has(s.trim().toLowerCase() as FileLayer)
    ? s.trim().toLowerCase()
    : 'unknown';
}

/** Pull the first JSON object out of a model reply (tolerates fences / prose). */
export function parseAnalysisJson(text: string): { summary: string; concepts: string[]; layer: string } {
  let summary = '';
  let concepts: string[] = [];
  let layer = 'unknown';
  const m = text.match(/\{[\s\S]*\}/);
  if (m) {
    try {
      const o = JSON.parse(m[0]) as { summary?: unknown; concepts?: unknown; layer?: unknown };
      if (typeof o.summary === 'string') summary = o.summary.trim();
      if (Array.isArray(o.concepts))
        concepts = o.concepts
          .map((c) => String(c).trim())
          .filter(Boolean)
          .slice(0, 5);
      layer = normalizeLayer(o.layer);
    } catch {
      /* fall through */
    }
  }
  if (!summary) summary = text.replace(/\s+/g, ' ').trim().slice(0, 160);
  return { summary: summary.slice(0, 200), concepts, layer };
}
