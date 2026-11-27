import assert from 'node:assert/strict';
import test from 'node:test';
import { CodeCatalog } from '../../dist/adapters/outbound/code/code-catalog.js';
import { digest } from '../../dist/domain/retrieval/utils/text.js';
import { SearchCode } from '../../dist/application/code/search-code.js';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { call, fixture } from '../../scripts/support/rag-fixture.mjs';

test('symbol language filters can recover a match below the unfiltered candidate window', async () => {
  const rows = Array.from({ length: 9 }, (_, id) => ({
    type: 'symbol',
    id,
    score: 1 / (id + 1),
    data: { id, file_path: id === 8 ? 'library.ts' : `vendor-${id}.js` },
  }));
  const search = new SearchCode(
    { lexical: (_id, _query, _type, depth) => rows.slice(0, depth) },
    { store: { profile: () => ({}) } },
  );
  for (const filter of [{ languages: ' typescript, TYPESCRIPT ' }, { excludeLanguages: ['JAVASCRIPT'] }]) {
    const result = await search.search(1, 'project', 'restoreCache', {
      mode: 'fts',
      type: 'symbols',
      limit: 1,
      ...filter,
    });
    assert.deepEqual(
      result.map((hit) => hit.data.file_path),
      ['library.ts'],
    );
  }
});

test(
  'CLI and stdio share code limits, language filters, ranking and index updates',
  { timeout: 60000 },
  async (t) => {
    const w = fixture(t);
    w.env.MCP_TOOLS = 'full';
    writeFileSync(join(w.repo, 'mirror.js'), 'export function restoreCache() { return "mirror"; }\n');
    await w.cli('index', w.repo, '--no-embeddings');
    const client = await w.serve(w.repo, '--no-watch', '--no-embeddings');
    try {
      const options = { query: 'restoreCache', mode: 'fts', type: 'symbols' };
      for (const [flag, key, language, wanted, excluded] of [
        ['--lang', 'languages', 'Typescript', 'cache.ts', 'mirror.js'],
        ['--exclude-lang', 'exclude_languages', 'TYPESCRIPT', 'mirror.js', 'cache.ts'],
      ]) {
        const cli = await w.cli(
          'search',
          options.query,
          w.repo,
          '--mode',
          'fts',
          '--type',
          'symbols',
          flag,
          language,
          '--limit',
          '0',
        );
        const mcp = await call(client, 'search', { ...options, [key]: [language], limit: 0 });
        for (const text of [cli.stdout, mcp]) {
          assert.ok(text.includes(wanted), text);
          assert.ok(!text.includes(excluded), text);
        }
      }
      const rankedCli = await w.cli(
        'search',
        options.query,
        w.repo,
        '--mode',
        'fts',
        '--type',
        'symbols',
        '--limit',
        '2',
      );
      const rankedMcp = await call(client, 'search', { ...options, limit: 2 });
      const cliFiles = Array.from(
        rankedCli.stdout.matchAll(/^\[symbol\]\s+([^:\r\n]+):/gm),
        (match) => match[1],
      );
      const mcpFiles = Array.from(rankedMcp.matchAll(/^File: ([^:\r\n]+):/gm), (match) => match[1]);
      assert.equal(cliFiles.length, 2);
      assert.deepEqual(mcpFiles, cliFiles);
      await assert.rejects(
        w.cli('search', options.query, w.repo, '--mode', 'fts', '--limit', '1.5'),
        /Invalid numeric argument/,
      );
      await assert.rejects(call(client, 'search', { ...options, limit: 1.5 }), /Invalid numeric argument/);
      assert.ok(!(await client.listTools()).tools.some((tool) => tool.name === 'search_global'));
      assert.match(await call(client, 'search_by_kind', { kind: 'function', limit: 0 }), /function/);
      writeFileSync(
        join(w.repo, 'new-file.ts'),
        'export function afterRefresh() { return "local_marker"; }\n',
      );
      const fromDisk = await call(client, 'grep_code', {
        pattern: 'local_marker',
        glob: 'new-file.ts',
        literal: true,
      });
      assert.match(fromDisk, /new-file\.ts:1/);
      assert.match(fromDisk, /disk fallback/);
      const started = await call(client, 'reindex', {});
      assert.match(started, /Indexing started/);
      let hit = '';
      const end = Date.now() + 12000;
      while (Date.now() < end) {
        hit = await call(client, 'search', { ...options, query: 'afterRefresh' });
        if (hit.includes('new-file.ts')) break;
        await delay(80);
      }
      assert.match(hit, /new-file\.ts/);
      assert.match((await w.cli('search', 'afterRefresh', w.repo, '--mode', 'fts')).stdout, /new-file\.ts/);
      assert.match(await call(client, 'pack_context', { query: 'afterRefresh' }), /top-file skeletons/);
      assert.match(await call(client, 'get_file_skeleton', { file_path: 'new-file.ts' }), /afterRefresh/);
      assert.match(await call(client, 'get_symbol_body', { symbol_name: 'afterRefresh' }), /local_marker/);
    } finally {
      await client.close();
    }
  },
);

test(
  'CLI enrichment uses a local mock and writes the summaries consumed by MCP',
  { timeout: 45000 },
  async (t) => {
    const w = fixture(t);
    await w.cli('index', w.repo, '--no-embeddings');
    const args = ['enrich', w.repo, '--mock', '--min-lines', '1', '--limit', '1'];
    assert.match((await w.cli(...args, '--dry-run')).stderr, /would enrich 1 file/);
    const run = await w.cli(...args, '--synthesize');
    assert.match(run.stderr, /1 file\(s\) enriched/);
    assert.match(run.stdout, /Architecture synthesis/);
    const client = await w.serve(w.repo, '--no-watch', '--no-embeddings');
    try {
      assert.ok(
        (await call(client, 'get_architecture', {})).includes(
          run.stdout.split('# Architecture synthesis')[1].trim(),
        ),
      );
    } finally {
      await client.close();
    }
  },
);

test('code reranking preserves the winning body window across RRF and uses the indexed revision only', async (t) => {
  const { repo } = fixture(t);
  const signature = 'restoreCache(key: string)';
  const text = [
    'export function restoreCache() {',
    ...Array(100).fill('  // padding for multiple indexed body windows'),
    '  return recoverEvictedEntry(key);',
    '}',
  ].join('\n');
  const file = { id: 1, project_id: 1, path: 'long.ts', language: 'typescript', content_hash: digest(text) };
  const symbol = {
    id: 1,
    project_id: 1,
    file_id: 1,
    file_path: file.path,
    line: 1,
    end_line: 103,
    signature,
    kind: 'function',
    name: 'restoreCache',
    comment: 'Rebuild the cache.',
  };
  const path = join(repo, file.path);
  writeFileSync(path, text);
  const db = {
    getProject: () => ({ root_path: repo }),
    listFiles: () => [file],
    getSymbolsByFile: () => [symbol],
    getFileById: () => file,
    getSymbolById: () => symbol,
    searchSymbols: () => [symbol],
    searchFiles: () => [file],
    searchFileContents: () => [],
  };
  const catalog = new CodeCatalog(db);
  const items = await catalog.items(1, repo);
  const windows = items.filter((item) => item.kind === 'symbol_body');
  const last = windows.at(-1);
  assert.ok(windows.length > 1);
  const asNeighbor = (item, score) => ({
    entity: item.entity,
    itemKey: item.key,
    kind: item.kind,
    hash: item.hash,
    score,
  });
  let winner = asNeighbor(last, 0.99);
  let documents;
  const search = new SearchCode(catalog, {
    store: { active: () => ({ id: 1 }), profile: () => ({ reranker: 'fixture' }) },
    query: async () => ({ hits: [asNeighbor(windows[0], 0.6), winner] }),
    models: {
      rerank: async (_profile, _query, rows) => {
        documents = new Map(rows.map((row) => [row.id, row.text]));
        return [...documents.keys()];
      },
    },
  });
  const ask = () =>
    search.searchWithDiag(1, 'sample', 'How are evicted entries recovered?', { mode: 'hybrid', type: 'all' });
  const base = signature + '\n' + symbol.comment;
  const exactWindow = text.slice(-1200);
  assert.ok(exactWindow.includes('recoverEvictedEntry'));
  assert.equal((await ask()).diagnostics.rerankBodyCount, 1);
  assert.equal(documents.get('symbol:1'), base + '\n' + exactWindow);
  assert.equal(documents.get('file:1'), file.path);

  winner = { ...winner, hash: 'mismatch' };
  assert.equal((await ask()).diagnostics.rerankBodyCount, 0);
  assert.equal(documents.get('symbol:1'), base);
  winner = asNeighbor(last, 0.99);
  writeFileSync(path, text.replace('recoverEvictedEntry', 'locallyEditedVersion'));
  assert.equal((await ask()).diagnostics.rerankBodyCount, 0);
  assert.equal(documents.get('symbol:1'), base);
  writeFileSync(path, text);
  assert.equal(
    (await catalog.matchedBodies(1, [{ symbol, neighbor: { ...winner, itemKey: undefined } }])).size,
    0,
  );
  assert.equal((await catalog.matchedBodies(2, [{ symbol, neighbor: winner }])).size, 0);
});
