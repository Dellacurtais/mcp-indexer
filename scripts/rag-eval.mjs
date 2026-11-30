import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const holdout = process.argv.includes('--holdout');
const [install, workspace, action = 'code', source] = process.argv.slice(2).filter((a) => a !== '--holdout');
if (!install || !workspace)
  throw Error('Usage: node scripts/rag-eval.mjs <installation> <scratch> code|docs [documentation-folder]');
const resolver = createRequire(join(resolve(install), 'package.json'));
const { Client } = await import(pathToFileURL(resolver.resolve('@modelcontextprotocol/sdk/client/index.js')));
const { StdioClientTransport } = await import(
  pathToFileURL(resolver.resolve('@modelcontextprotocol/sdk/client/stdio.js'))
);
const cli = join(resolve(install), 'dist/cli/index.js');
const scratch = resolve(workspace);
const repo = join(scratch, 'corpus');
const data = join(scratch, 'index');
mkdirSync(data, { recursive: true });
const env = {
  ...process.env,
  MCP_DATA_DIR: data,
  MCP_INDEX_DB: join(data, 'index.db'),
  MCP_EXEC: '0',
  MCP_EMBEDDINGS: 'local',
};
const loadLabels = (name) => JSON.parse(readFileSync(join(here, '../evals/rag', name + '.json'), 'utf8'));
const original = loadLabels(action);
const dataset = holdout ? action + '-holdout' : action;
const gold = holdout ? loadLabels(dataset) : original;
const cliRun = (...args) =>
  execFileSync(process.execPath, [cli, ...args], { env, stdio: 'inherit', timeout: 1200000 });
if (action === 'code') {
  for (const [path] of original) {
    const file = join(repo, path);
    mkdirSync(dirname(file), { recursive: true });
    const body = execFileSync('git', ['-C', resolve(install), 'show', 'c8f343d:' + path], { maxBuffer: 4e6 });
    writeFileSync(file, body);
  }
  cliRun('index', repo);
} else {
  if (!source) throw Error('Pass the CodeStudio docs/rag directory');
  cliRun('docs', 'add', 'manual', source);
  cliRun('docs', 'index', 'manual');
}
const client = new Client({ name: 'rag-quality', version: '1' });
const transport = new StdioClientTransport({
  command: process.execPath,
  args: [cli, 'serve', ...(action === 'code' ? [repo, '--no-watch'] : ['--collection', 'manual'])],
  env,
  stderr: 'inherit',
});
await client.connect(transport);
const details = [];
try {
  for (const mode of ['fts', 'vector', 'hybrid']) {
    for (const [path, exactOrQuestion, conceptOrHeading] of gold) {
      const cases =
        action === 'code'
          ? [
              ['concept', conceptOrHeading],
              ...(exactOrQuestion === 'get' ? [] : [['exact', exactOrQuestion]]),
            ]
          : [['section', exactOrQuestion]];
      for (const [kind, query] of cases) {
        const start = performance.now();
        const result = await client.callTool(
          {
            name: action === 'code' ? 'search' : 'rag_search_docs',
            arguments: {
              query,
              mode,
              limit: action === 'code' ? 10 : 5,
              ...(action === 'code' ? { type: 'symbols' } : {}),
            },
          },
          undefined,
          { timeout: 120000 },
        );
        const ms = performance.now() - start;
        if (result.isError) throw Error(result.content[0]?.text);
        const raw = result.content.map((c) => c.text ?? '').join('\n');
        const content = action === 'code' ? raw.replaceAll('\\', '/') : raw;
        const hits =
          action === 'code'
            ? content.split(/(?=## \[(?:file|symbol)\])/g).filter((s) => s.includes('## ['))
            : JSON.parse(content).hits;
        const index = hits.findIndex((h) =>
          action === 'code'
            ? h.includes(path) && (kind !== 'exact' || h.includes('[symbol] ' + exactOrQuestion + ' '))
            : decodeURI(h.uri).includes('/' + path) && h.heading.includes(conceptOrHeading),
        );
        details.push({ mode, path, query, kind, rank: index + 1, ms: Math.round(ms) });
      }
    }
  }
} finally {
  await client.close();
}
const summary = [];
for (const mode of ['fts', 'vector', 'hybrid'])
  for (const kind of [...new Set(details.map((r) => r.kind))]) {
    const rows = details.filter((x) => x.mode === mode && x.kind === kind);
    const times = rows.map((x) => x.ms).sort((a, b) => a - b);
    summary.push({
      mode,
      kind,
      total: rows.length,
      hits: rows.filter((x) => x.rank).length,
      ndcg: Number(
        (rows.reduce((s, r) => s + (r.rank ? 1 / Math.log2(1 + r.rank) : 0), 0) / rows.length).toFixed(3),
      ),
      p95_ms: times[Math.ceil(times.length * 0.95) - 1],
    });
  }
writeFileSync(join(scratch, dataset + '-results.json'), JSON.stringify({ summary, details }, null, 2));
console.log(JSON.stringify(summary));
