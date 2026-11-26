import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { createServer } from 'node:http';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';

const execute = promisify(execFile);
const cli = fileURLToPath(new URL('../../dist/cli/index.js', import.meta.url));
export function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), 'rag-indexer-'));
  const repo = join(root, 'sample'),
    other = join(root, 'other'),
    docs = join(root, 'manual'),
    data = join(root, 'data');
  for (const folder of [repo, other, docs, data]) mkdirSync(folder);
  writeFileSync(
    join(repo, 'cache.ts'),
    'export const CACHE_FORMAT = 2;\nexport function restoreCache() { return "cached snapshot"; }\n',
  );
  writeFileSync(join(other, 'private.ts'), 'export function privateOther() { return "other"; }\n');
  const env = { ...process.env, MCP_DATA_DIR: data, MCP_INDEX_DB: join(data, 'index.db'), MCP_EXEC: '0' };
  t.after(() => rmSync(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }));
  return {
    root,
    repo,
    other,
    docs,
    env,
    cli: (...args) => execute(process.execPath, [cli, ...args], { env, timeout: 90000, maxBuffer: 2e6 }),
    async serve(...args) {
      const client = new Client({ name: 'rag-integration', version: '1' });
      await client.connect(
        new StdioClientTransport({
          command: process.execPath,
          args: [cli, 'serve', ...args],
          env,
          stderr: 'pipe',
        }),
      );
      return client;
    },
  };
}
export async function httpFixture(t) {
  const requests = [];
  const state = { offline: false };
  const server = createServer(async (req, res) => {
    requests.push(req.url);
    if (req.url === '/embeddings' || req.url === '/rerank') {
      let body = '';
      for await (const piece of req) body += piece;
      const input = JSON.parse(body);
      res.setHeader('content-type', 'application/json');
      if (req.url === '/rerank') {
        res.end(JSON.stringify({ results: input.documents.map((_, index) => ({ index })).reverse() }));
        return;
      }
      res.end(
        JSON.stringify({
          data: input.input.map((s, index) => ({ index, embedding: /cache/i.test(s) ? [1, 0] : [0, 1] })),
        }),
      );
      return;
    }
    if (state.offline) {
      res.writeHead(503).end();
      return;
    }
    if (req.url === '/robots.txt') {
      res.end('User-agent: *\nDisallow: /secret');
      return;
    }
    res.setHeader('content-type', 'text/html');
    if (req.url === '/guide')
      res.end(
        '<main><h1>Web Manual</h1><p>Webseed</p><a href="/topic">Next</a> <a href="/secret">Restricted</a><a href="http://outside.invalid/escape">Outside</a></main>',
      );
    else if (req.url === '/topic')
      res.end(
        '<article><h2 id="web-anchor">Snapshots</h2><p>Webtopic snapshot reference.</p><a href="/deeper">Deep</a></article>',
      );
    else res.end('Excluded');
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(
    () =>
      new Promise((resolve) => {
        server.close(resolve);
        server.closeAllConnections();
      }),
  );
  return { url: 'http://127.0.0.1:' + server.address().port, requests, state };
}
export function writePdf(path) {
  const stream = 'BT /F1 12 Tf 20 100 Td (PDFfolio snapshot reference) Tj ET';
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Count 1 /Kids [3 0 R] >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 200] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    '<< /Length ' + stream.length + ' >>\nstream\n' + stream + '\nendstream',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ];
  let body = '%PDF-1.4\n';
  const offsets = [0];
  for (const [i, obj] of objects.entries()) {
    offsets.push(body.length);
    body += i + 1 + ' 0 obj\n' + obj + '\nendobj\n';
  }
  const start = body.length;
  body +=
    'xref\n0 6\n0000000000 65535 f \n' +
    offsets
      .slice(1)
      .map((n) => String(n).padStart(10, '0') + ' 00000 n \n')
      .join('') +
    'trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n' +
    start +
    '\n%%EOF';
  writeFileSync(path, body, 'ascii');
}
export async function call(client, name, args = {}) {
  const response = await client.callTool({ name, arguments: args });
  if (response.isError) throw Error(response.content[0].text);
  return response.content[0].text;
}
export async function json(client, name, args) {
  return JSON.parse(await call(client, name, args));
}
