import assert from 'node:assert/strict';
import test from 'node:test';
import { load } from 'cheerio';
import ts from 'typescript';
import { buildDashboardApp } from '../../src/adapters/inbound/dashboard/server.js';

test('the dashboard serves the entire browser module graph from the compiled entry', async () => {
  const app = buildDashboardApp();
  const home = await app.request('/');
  assert.match(home.headers.get('content-type') ?? '', /text\/html/);
  const page = load(await home.text());
  assert.equal(page('script').length, 1);
  const entry = page('script[type=module]').attr('src');
  assert.ok(entry);
  const pending = [entry];
  const visited = new Set<string>();
  while (pending.length) {
    const path = pending.pop()!;
    if (visited.has(path)) continue;
    visited.add(path);
    const response = await app.request(path);
    assert.equal(response.status, 200, path);
    assert.match(response.headers.get('content-type') ?? '', /javascript/, path);
    const code = await response.text();
    for (const { fileName } of ts.preProcessFile(code, true, true).importedFiles) {
      assert.ok(fileName.startsWith('.'), fileName);
      const target = new URL(fileName, 'http://localhost' + path);
      assert.match(target.pathname, /^\/browser\/.+\.js$/, fileName);
      pending.push(target.pathname);
    }
  }
  for (const feature of ['projects', 'documentation', 'configuration', 'search', 'explorer'])
    assert.ok(
      [...visited].some((path) => path.startsWith('/browser/' + feature + '/')),
      feature,
    );
  for (const node of page('link[rel=stylesheet]').toArray()) {
    const href = page(node).attr('href')!;
    const css = await app.request(href);
    assert.equal(css.status, 200, href);
    assert.match(css.headers.get('content-type') ?? '', /text\/css/, href);
  }
});

test('missing modules and APIs return 404; page navigation returns the dashboard', async () => {
  const app = buildDashboardApp();
  for (const path of ['/browser/missing.js', '/browser/main.ts', '/app.js', '/api/missing', '/missing.css'])
    assert.equal((await app.request(path)).status, 404, path);
  assert.match(await (await app.request('/dashboard')).text(), /<title>code-context/);
});
