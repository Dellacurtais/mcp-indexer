import {
  ANCHOR,
  MARKER_RESERVE,
  MAX_ROWS,
  MIN_ROWS,
  NDJSON_MIN_RATIO,
  QUERY_MAX,
} from './constants/json-crush.js';
import type { JsonCrushInput, JsonCrushOutput, Row } from './interfaces/json-crush.js';

function tokenize(s: string): string[] {
  return s.toLowerCase().match(/[a-z0-9_]{2,}/g) ?? [];
}

/** Parse content into rows + the shape to re-serialize as, or null if N/A. */
function parseRows(content: string): { rows: Row[]; mode: 'array' | 'ndjson' } | null {
  const trimmed = content.trim();
  // Top-level JSON array.
  if (trimmed.startsWith('[')) {
    try {
      const parsed: unknown = JSON.parse(trimmed);
      if (Array.isArray(parsed) && parsed.length >= MIN_ROWS && parsed.length <= MAX_ROWS) {
        return { mode: 'array', rows: parsed.map((v, idx) => ({ idx, text: JSON.stringify(v) })) };
      }
    } catch {
      /* not a single JSON array — fall through */
    }
    return null;
  }
  // NDJSON: many non-empty lines, most of which parse as JSON objects/arrays.
  const lines = content.split('\n').filter((l) => l.trim());
  if (lines.length < MIN_ROWS || lines.length > MAX_ROWS) return null;
  let ok = 0;
  for (const l of lines) {
    const t = l.trim();
    if (t.startsWith('{') || t.startsWith('[')) {
      try {
        JSON.parse(t);
        ok++;
      } catch {
        /* not json */
      }
    }
  }
  if (ok / lines.length < NDJSON_MIN_RATIO) return null;
  return { mode: 'ndjson', rows: lines.map((text, idx) => ({ idx, text })) };
}

export function jsonCrush({ content, cap, query }: JsonCrushInput): JsonCrushOutput {
  const pass: JsonCrushOutput = { content, applied: false };
  if (content.length <= cap) return pass;
  const parsed = parseRows(content);
  if (!parsed) return pass;
  const { rows, mode } = parsed;

  // 1. Dedup exact-duplicate rows (keep first occurrence).
  const seen = new Set<string>();
  const unique: Row[] = [];
  let duplicates = 0;
  for (const r of rows) {
    if (seen.has(r.text)) {
      duplicates++;
      continue;
    }
    seen.add(r.text);
    unique.push(r);
  }

  // 2. Score by lexical overlap with the query (0 when no query → order kept).
  const qtokens = query ? new Set(tokenize(query.slice(0, QUERY_MAX))) : null;
  const score = (text: string): number => {
    if (!qtokens || qtokens.size === 0) return 0;
    let hits = 0;
    for (const t of new Set(tokenize(text))) if (qtokens.has(t)) hits++;
    return hits;
  };

  // 3. Anchors: the first/last ANCHOR rows (original order) always survive.
  const keep = new Set<number>();
  for (const r of unique.slice(0, ANCHOR)) keep.add(r.idx);
  for (const r of unique.slice(Math.max(ANCHOR, unique.length - ANCHOR))) keep.add(r.idx);

  // 4. Budget fill: remaining rows by score desc, then original index asc.
  const budget = Math.max(0, cap - MARKER_RESERVE);
  let used = unique.filter((r) => keep.has(r.idx)).reduce((n, r) => n + r.text.length + 1, 0);
  const middle = unique
    .filter((r) => !keep.has(r.idx))
    .map((r) => ({ r, s: score(r.text) }))
    .sort((a, b) => b.s - a.s || a.r.idx - b.r.idx);
  for (const { r } of middle) {
    const cost = r.text.length + 1;
    if (used + cost > budget) continue;
    keep.add(r.idx);
    used += cost;
  }

  const kept = unique.filter((r) => keep.has(r.idx)).sort((a, b) => a.idx - b.idx);
  const elided = unique.length - kept.length;
  if (duplicates === 0 && elided === 0) return pass; // nothing saved

  const body =
    mode === 'array' ? '[' + kept.map((r) => r.text).join(',\n') + ']' : kept.map((r) => r.text).join('\n');
  const marker =
    `\n[smart-reducer: json-crush — kept ${kept.length}/${rows.length} rows` +
    (duplicates ? `; dropped ${duplicates} duplicate(s)` : '') +
    (elided ? `; elided ${elided} lower-relevance row(s) — re-run with narrower params if needed` : '') +
    `]\n`;
  const out = body + marker;
  if (out.length >= content.length) return pass; // reducer didn't help
  return { content: out, applied: true };
}
export type { JsonCrushInput, JsonCrushOutput } from './interfaces/json-crush.js';
