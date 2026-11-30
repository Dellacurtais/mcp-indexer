/**
 * Search performance + token-economy baseline. Runs a fixed query set against the
 * real index (in-process via searchWithDiag) and reports, per query/mode:
 * planner route, cold/warm latency (cache), raw vs final result count (shows the
 * language-filter over-fetch), output bytes (token economy), and the FTS/vector/
 * content/variant diagnostic counts. Plus project coverage/stale.
 *
 *   MCP_DATA_DIR=<index store> EVAL_REPO=<repo> node scripts/perf-search.mjs [--json]
 *   (defaults: EVAL_REPO=D:/code-context)
 *
 * Uses the public search engine and MCP presenter to measure filtered results.
 */
import { openProject } from '../dist/bootstrap/workspace.js';
import { renderSearch } from '../dist/adapters/inbound/mcp/tools/utils/search-output.js';

const REPO = process.env.EVAL_REPO || 'D:/code-context';
const AS_JSON = process.argv.includes('--json');
const LIMIT = 20;

const QUERIES = [
  { q: 'BedrockReranker', mode: 'auto', note: 'identifier→fts' },
  { q: 'resolveAllowlist', mode: 'auto', note: 'identifier→fts' },
  { q: 'how does output capping work', mode: 'auto', note: 'NL→hybrid/vector' },
  { q: 'where are MCP tools registered', mode: 'auto', note: 'NL→hybrid/vector' },
  { q: 'output capping', mode: 'fts', note: '2-word, 1 common (OR-flood)' },
  { q: 'reranker', mode: 'auto', langs: ['typescript'], note: 'language filter (over-fetch)' },
];

const opened = openProject(REPO, {});
const { db, project, runtime } = opened;
const hs = runtime.search;

const rows = [];
for (const { q, mode, langs, note } of QUERIES) {
  const opts = { mode, type: 'all', limit: LIMIT, languages: langs };

  const t0 = performance.now();
  const { results: final, diagnostics: diag } = await hs.searchWithDiag(project.id, project.name, q, opts);
  const coldMs = performance.now() - t0;

  const t1 = performance.now();
  await hs.searchWithDiag(project.id, project.name, q, opts); // cache hit
  const warmMs = performance.now() - t1;

  const raw = diag.rankedCandidates ?? final.length;
  const outBytes = Buffer.byteLength(renderSearch(final, diag));

  rows.push({
    query: q,
    mode,
    note,
    route: diag.plannerMode ?? mode,
    cold_ms: +coldMs.toFixed(1),
    warm_ms: +warmMs.toFixed(1),
    raw,
    final: final.length,
    overfetch: langs?.length ? raw - final.length : 0,
    out_bytes: outBytes,
    fts: diag.ftsCount ?? 0,
    content: diag.contentCount ?? 0,
    vec_raw: diag.vectorRawMatches ?? 0,
    vec_hyd: diag.vectorRehydrated ?? 0,
    variants: (diag.queryVariants ?? []).length,
  });
}

const cov = db.getEmbeddingCoverage(project.id);
const stale = db.countSemanticStale(project.id);
const pct = (e, t) => (t > 0 ? Math.round((e / t) * 100) : 0);
const coverage = {
  files_pct: pct(cov.files_embedded, cov.files_total),
  symbols_pct: pct(cov.symbols_embedded, cov.symbols_total),
  bodies_pct: pct(cov.symbol_bodies_embedded, cov.symbol_bodies_total),
  semantic_stale: stale,
};

await opened.close();

if (AS_JSON) {
  console.log(JSON.stringify({ coverage, rows }, null, 2));
} else {
  console.log(`coverage: files ${coverage.files_pct}% · symbols ${coverage.symbols_pct}% · bodies ${coverage.bodies_pct}% · stale ${coverage.semantic_stale}\n`);
  const cols = ['query', 'mode', 'route', 'cold_ms', 'warm_ms', 'raw', 'final', 'overfetch', 'out_bytes', 'fts', 'content', 'vec_raw', 'vec_hyd', 'variants'];
  console.log(cols.join('\t'));
  for (const r of rows) console.log(cols.map((c) => r[c]).join('\t'));
}
