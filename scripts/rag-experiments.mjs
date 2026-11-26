import { readFileSync, mkdtempSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import Database from 'better-sqlite3';
import { openProject } from '../dist/bootstrap/workspace.js';
import { CodeRuntime } from '../dist/bootstrap/code-runtime.js';
import { disposeModels } from '../dist/adapters/outbound/models/profile-models.js';
import { e5Profile } from '../dist/domain/retrieval/profiles.js';

// Run after rag-eval.mjs has indexed the code sample. Settings are changed on a private SQLite backup.
const [location, modelDirectory] = process.argv.slice(2);
if (!location)
  throw Error('Usage: node scripts/rag-experiments.mjs <code-eval-scratch> [local-SmolLM2-ONNX-folder]');
const base = resolve(location),
  snapshot = mkdtempSync(join(tmpdir(), 'code-context-ablation-'));
process.env.MCP_DATA_DIR = snapshot;
process.env.MCP_INDEX_DB = join(snapshot, 'experiment.db');
const original = new Database(join(base, 'index', 'index.db'), { readonly: true });
await original.backup(process.env.MCP_INDEX_DB);
original.close();
const gold = JSON.parse(readFileSync(new URL('../evals/rag/code.json', import.meta.url), 'utf8'));
const opened = openProject(join(base, 'corpus'), {});
const { providerStore, project, db } = opened;
const scope = 'code:' + project.id;
let generator, server;
const results = [];
try {
  if (modelDirectory) {
    const { pipeline } = await import('@huggingface/transformers');
    generator = await pipeline('text-generation', resolve(modelDirectory), {
      device: 'cpu',
      dtype: 'q4',
      session_options: { intraOpNumThreads: 4, interOpNumThreads: 1 },
    });
    server = createServer(async (req, res) => {
      try {
        let body = '';
        for await (const bytes of req) body += bytes;
        const { messages } = JSON.parse(body);
        const result = await generator(messages, {
          max_new_tokens: 48,
          do_sample: false,
          return_full_text: false,
        });
        res.setHeader('content-type', 'application/json');
        res.end(
          JSON.stringify({
            choices: [
              {
                message: {
                  content: Array.isArray(result[0].generated_text)
                    ? result[0].generated_text.at(-1).content
                    : result[0].generated_text,
                },
              },
            ],
          }),
        );
      } catch (error) {
        res.writeHead(500).end(String(error));
      }
    });
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  }
  for (const variant of ['hybrid', 'graph', ...(server ? ['hyde'] : []), 'reranker']) {
    process.env.MCP_PIPELINES_GRAPH_EXPANSION = variant === 'graph' ? '1' : '0';
    if (variant === 'hyde') {
      process.env.RAG_HYDE_ENDPOINT = 'http://127.0.0.1:' + server.address().port;
      process.env.RAG_HYDE_MODEL = 'SmolLM2-135M-Instruct-Q4';
    } else {
      delete process.env.RAG_HYDE_ENDPOINT;
      delete process.env.RAG_HYDE_MODEL;
    }
    const runtime = new CodeRuntime(db, providerStore);
    runtime.rag.semantic.store.configure(
      scope,
      variant === 'reranker' ? { ...e5Profile, reranker: 'Xenova/bge-reranker-base' } : e5Profile,
    );
    const details = [];
    for (const [file, , query] of gold) {
      const start = performance.now();
      const { results, diagnostics } = await runtime.search.searchWithDiag(project.id, project.name, query, {
        mode: 'hybrid',
        type: 'all',
        limit: 10,
      });
      if (diagnostics.vectorError || diagnostics.rerankError || diagnostics.expansionError)
        throw Error(JSON.stringify(diagnostics));
      const index = results.findIndex((r) => (r.type === 'file' ? r.data.path : r.data.file_path) === file);
      details.push({
        file,
        rank: index + 1,
        ms: Math.round(performance.now() - start),
        neighbors: diagnostics.graphExpansionCount ?? 0,
        variants: diagnostics.queryVariants?.length ?? 0,
      });
    }
    const summary = {
      variant,
      hits: details.filter((r) => r.rank).length,
      total: details.length,
      ndcg: Number(
        (details.reduce((s, r) => s + (r.rank ? 1 / Math.log2(1 + r.rank) : 0), 0) / details.length).toFixed(
          3,
        ),
      ),
      p95_ms: details.map((r) => r.ms).sort((a, b) => a - b)[Math.ceil(details.length * 0.95) - 1],
      addedNeighbors: details.reduce((s, r) => s + r.neighbors, 0),
      expanded: details.filter((r) => r.variants > 1).length,
    };
    results.push({ summary, details });
    writeFileSync(join(base, 'experiments.json'), JSON.stringify(results, null, 2));
    console.log(summary);
  }
} finally {
  if (server) {
    server.closeAllConnections();
    await new Promise((r) => server.close(r));
  }
  await generator?.dispose();
  await disposeModels();
  await opened.close();
}
