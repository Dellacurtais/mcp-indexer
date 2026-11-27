import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, test } from 'node:test';
import { pathToFileURL } from 'node:url';
import { startDashboardBrowser } from './browser-fixture.js';
import { selectTab, waitText } from './utils/browser.js';

let dashboard: Awaited<ReturnType<typeof startDashboardBrowser>>;
const cleanup: Array<() => void | Promise<void>> = [];
before(async () => {
  dashboard = await startDashboardBrowser(cleanup);
});
after(async () => {
  for (const close of cleanup) await close();
});

test('projects register a folder, receive indexing events and search the resulting symbols', async (t) => {
  const page = await dashboard.page(t);
  await page.goto(dashboard.url + '/#unknown');
  await waitText(page, '#projects-list', 'sample');
  assert.equal(await page.locator('.tab.active').getAttribute('href'), '#projects');
  await page.click('#btn-add-project');
  await page.click('#btn-cancel-add');
  await page.click('#btn-add-project');
  await page.fill('#new-project-path', dashboard.newProject + '/missing');
  await page.click('#btn-confirm-add');
  await page.locator('#add-project-error').waitFor({ state: 'visible' });
  await page.fill('#new-project-path', dashboard.newProject);
  await page.click('#btn-confirm-add');
  const row = page.locator('.project-row', { hasText: 'Frontend & docs' });
  await row.getByRole('button', { name: 'Ver cobertura' }).click();
  await waitText(page, '.project-row .stats', 'arquivos 0%');
  await row.getByRole('button', { name: 'Perfil de busca' }).click();
  const editor = page.locator('#project-profile-fields');
  await editor.locator('select[name=profile]').selectOption('openai');
  assert.equal(await editor.locator('[name=dimensions]').inputValue(), '1536');
  await editor.getByRole('button', { name: 'Salvar perfil' }).click();
  await waitText(page, '#project-profile-fields [data-profile-status]', 'Perfil salvo');
  await page.click('#close-project-profile');
  // Exercise the real child process and event stream with offline structural indexing.
  await page.route('**/api/projects/*/index', async (route) => {
    assert.deepEqual(route.request().postDataJSON(), {});
    const response = await route.fetch({ postData: { noEmbeddings: true } });
    await route.fulfill({ response });
  });
  await row.getByRole('button', { name: 'Indexar' }).click();
  await waitText(page, '#index-phase', 'Concluída');
  await waitText(page, '.project-row .stats', '1 arquivo');
  await selectTab(page, 'search');
  await page.locator('#search-project option', { hasText: 'Frontend & docs' }).waitFor({ state: 'attached' });
  await page.selectOption('#search-project', dashboard.newProject);
  await page.selectOption('#search-mode', 'fts');
  await page.selectOption('#search-type', 'symbols');
  await page.fill('#search-query', 'openPanel');
  await page.click('#btn-search');
  await waitText(page, '#search-results .kind', 'openPanel');
  await waitText(page, '#search-results .path', 'panel.ts:1');
  await page.selectOption('#search-type', 'files');
  await page.fill('#search-query', 'panel');
  await page.click('#btn-search');
  await waitText(page, '#search-results .kind', '[file]');
  await page.goBack();
  await page.locator('#view-projects').waitFor({ state: 'visible' });
});

test('documentation registers, indexes, links, searches and reads the selected collection', async (t) => {
  const page = await dashboard.page(t);
  await page.goto(dashboard.url + '/#docs');
  await waitText(page, '#doc-coverage', 'primeira fonte');
  await page.fill('#doc-name', 'manual do painel');
  await page.fill('#doc-source', dashboard.workspace.docs);
  await page.click('#doc-add');
  await waitText(page, '#doc-coverage', pathToFileURL(dashboard.workspace.docs).href);
  await page.locator('#doc-actions summary').click();
  const profile = page.locator('#doc-profile-fields');
  await profile.locator('select[name=profile]').selectOption('openrouter');
  assert.equal(await profile.locator('[name=dimensions]').inputValue(), '2048');
  await profile.getByRole('button', { name: 'Salvar perfil' }).click();
  await waitText(page, '#doc-profile-fields [data-profile-status]', 'Perfil salvo');
  // Route embedding requests to the offline embedding fixture for the real index and query.
  await dashboard.runCli(
    'docs',
    'profile',
    'manual do painel',
    'remote',
    '--model',
    'fixture',
    '--revision',
    'r1',
    '--dimensions',
    '2',
    '--endpoint',
    dashboard.embeddingUrl,
  );
  await page.click('#doc-index');
  await waitText(page, '#doc-status', 'Indexação concluída.');
  await page.fill('#doc-project', dashboard.workspace.repo);
  await page.click('#doc-link');
  await waitText(page, '#doc-status', 'Projeto vinculado.');
  await page.fill('#doc-question', 'restoreCache');
  await page.click('#doc-find');
  const passage = page.locator('#doc-hits button').filter({ hasText: 'Restaurar cache' }).first();
  await passage.click();
  await waitText(page, '#doc-preview', 'recupera as entradas do cache');
  const offsets: string[] = [];
  await page.route('**/api/docs/*/read/**', async (route) => {
    const offset = new URL(route.request().url()).searchParams.get('offset')!;
    offsets.push(offset);
    await route.fulfill({
      json:
        offset === '0' ? { content: 'parte A ', next_offset: 8 } : { content: 'parte B', next_offset: null },
    });
  });
  await passage.click();
  await waitText(page, '#doc-preview', 'parte A parte B');
  assert.deepEqual(offsets, ['0', '8']);
  await page.click('#doc-unlink');
  await waitText(page, '#doc-status', 'Vínculo removido.');
});

test('configuration saves model choices and keeps stored credentials when other fields change', async (t) => {
  const page = await dashboard.page(t);
  const model = {
    id: 'regional',
    resolvedId: 'us.regional',
    label: 'Modelo <regional>',
    needsInference: true,
    price: { inPerMTok: 1, outPerMTok: 2 },
    provider: 'AWS',
    supportsStream: true,
  };
  let available = true;
  await page.route('**/api/models', (route) =>
    route.fulfill({
      json: available
        ? { models: [model], region: 'us-east-1' }
        : { models: [], error: 'Catálogo indisponível', hint: 'Tente novamente' },
    }),
  );
  await page.route('**/api/config/test-aws', (route) => {
    assert.deepEqual(route.request().postDataJSON(), {
      region: 'us-east-1',
      model: 'us.regional',
      inference: true,
    });
    return route.fulfill({ json: { ok: true, stage: 'converse', modelsFound: 1, modelId: 'us.regional' } });
  });
  await page.goto(dashboard.url + '/#config');
  await waitText(page, '#env-path', dashboard.settings);
  assert.equal(await page.inputValue('#aws-secret-access-key'), '');
  await page.click('#btn-toggle-secret');
  assert.equal(await page.locator('#aws-secret-access-key').getAttribute('type'), 'text');
  await page.fill('#aws-region', 'us-east-1');
  await page.selectOption('#enrich-provider', 'bedrock');
  await page.getByRole('button', { name: /Modelo <regional>/ }).click();
  await page.selectOption('#explorer-model', 'regional');
  await page.click('#btn-test-aws');
  await waitText(page, '#aws-test-result', 'converse: us.regional');
  const saved = page.waitForRequest(
    (request) => request.url().endsWith('/api/config') && request.method() === 'POST',
  );
  await page.click('#btn-save-config');
  const updates = (await saved).postDataJSON();
  assert.equal(updates.AWS_SECRET_ACCESS_KEY, undefined);
  assert.equal(updates.AWS_SESSION_TOKEN, undefined);
  assert.equal(updates.CODE_CONTEXT_ANALYSIS_INFERENCE, '1');
  assert.equal(updates.CODE_CONTEXT_EXPLORER_MODEL, 'regional');
  await waitText(page, '#config-save-result', 'Configuração salva.');
  available = false;
  await page.click('#btn-refresh-models');
  await waitText(page, '#models-status', 'Catálogo indisponível');
  await page.fill('#aws-session-token', 'updated-fixture');
  await page.click('#btn-save-config');
  await page.waitForFunction(
    () => !(document.querySelector('#btn-save-config') as HTMLButtonElement).disabled,
  );
  const env = readFileSync(dashboard.settings, 'utf8');
  assert.match(env, /^AWS_SECRET_ACCESS_KEY=fixture-secret$/m);
  assert.match(env, /^AWS_SESSION_TOKEN=updated-fixture$/m);
  assert.match(env, /^CODE_CONTEXT_ANALYSIS_MODEL=regional$/m);
  assert.match(env, /^CODE_CONTEXT_EXPLORER_MODEL=regional$/m);
});

test('Copilot handles an expired device code, authorization, model selection and logout', async (t) => {
  const page = await dashboard.page(t);
  let connected = false;
  let expired = true;
  let polls = 0;
  await page.route('**/api/models', (route) => route.fulfill({ json: { models: [] } }));
  await page.route('**/api/copilot/status', (route) =>
    route.fulfill({ json: { connected, login: connected ? 'fixture-user' : null } }),
  );
  await page.route('**/api/copilot/login/start', (route) =>
    route.fulfill({
      json: {
        loginId: 'fixture/login',
        user_code: 'ABCD',
        verification_uri: 'https://github.com/login/device',
        interval: 1,
      },
    }),
  );
  await page.route('**/api/copilot/login/status?*', (route) => {
    assert.equal(new URL(route.request().url()).searchParams.get('loginId'), 'fixture/login');
    if (expired) return route.fulfill({ status: 404, json: { status: 'unknown' } });
    connected = ++polls === 2;
    return route.fulfill({ json: { status: connected ? 'connected' : 'pending', interval: 1 } });
  });
  await page.route('**/api/copilot/models', (route) =>
    route.fulfill({
      json: {
        models: [
          {
            id: 'copilot-test',
            label: 'Modelo Copilot',
            resolvedId: 'copilot-test',
            provider: 'GitHub Copilot',
            needsInference: false,
            supportsStream: true,
            price: { inPerMTok: 0, outPerMTok: 0 },
          },
        ],
      },
    }),
  );
  await page.route('**/api/copilot/logout', (route) => {
    connected = false;
    return route.fulfill({ json: { connected } });
  });
  await page.goto(dashboard.url + '/#config');
  await waitText(page, '#copilot-state', 'Não conectado');
  await page.selectOption('#enrich-provider', 'copilot');
  await waitText(page, '#models-status', 'Conecte o Copilot');
  await page.click('#btn-copilot-connect');
  await waitText(page, '#copilot-poll', 'expirou');
  expired = false;
  await page.click('#btn-copilot-connect');
  await waitText(page, '#copilot-code', 'ABCD');
  assert.equal(await page.getAttribute('#copilot-uri', 'href'), 'https://github.com/login/device');
  await waitText(page, '#copilot-state', 'fixture-user');
  await page.getByRole('button', { name: /Modelo Copilot/ }).click();
  await page.click('#btn-copilot-disconnect');
  await waitText(page, '#copilot-state', 'Não conectado');
  await waitText(page, '#models-status', 'Conecte o Copilot');
});

test('a slower earlier search cannot replace the latest results', async (t) => {
  const page = await dashboard.page(t);
  await page.goto(dashboard.url + '/#search');
  await page.locator('#search-project option', { hasText: 'sample' }).waitFor({ state: 'attached' });
  await page.selectOption('#search-project', { label: 'sample' });
  let release!: () => void;
  const delayed = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route('**/api/search', async (route) => {
    const { query } = route.request().postDataJSON();
    if (query === 'primeira') await delayed;
    await route.fulfill({
      json: { results: [{ type: 'file', score: 1, data: { path: query + '.ts', language: 'ts' } }] },
    });
  });
  const first = page.waitForRequest((request) => request.url().endsWith('/api/search'));
  await page.fill('#search-query', 'primeira');
  await page.click('#btn-search');
  await first;
  await page.fill('#search-query', 'segunda');
  await page.click('#btn-search');
  await waitText(page, '#search-results', 'segunda.ts');
  const old = page.waitForResponse(
    (res) => res.url().endsWith('/api/search') && res.request().postDataJSON().query === 'primeira',
  );
  release();
  await (await old).finished();
  await page.evaluate(
    () => new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))),
  );
  assert.deepEqual(await page.locator('#search-results .path').allTextContents(), ['segunda.ts']);
});

test('Explorer reads persisted metrics, tool calls and the report for the selected project', async (t) => {
  const page = await dashboard.page(t);
  await page.goto(dashboard.url + '/#explore');
  await page.locator('#explore-project option', { hasText: 'sample' }).waitFor({ state: 'attached' });
  await page.selectOption('#explore-project', { label: 'sample' });
  await page.getByRole('button', { name: /Investigar <cache> & relatório/ }).click();
  await waitText(page, '#explore-detail-meta', '1.250');
  await waitText(page, '#explore-detail-meta', '1,3 s');
  await waitText(page, '#explore-detail-trail', 'restoreCache');
  assert.equal(await page.textContent('#explore-detail-report'), 'Primeira linha\nSegunda linha');
  await page.click('#btn-explore-close');
  await page.locator('#explore-detail').waitFor({ state: 'hidden' });
  await page.click('#btn-explore-refresh');
  await waitText(page, '#explore-runs', 'Investigar <cache>');
});

test('all five views fit desktop and mobile, and source type and search shortcuts work from the keyboard', async (t) => {
  const page = await dashboard.page(t);
  await page.goto(dashboard.url + '/#docs');
  for (const width of [1440, 375]) {
    await page.setViewportSize({ width, height: 840 });
    for (const tab of ['projects', 'search', 'explore', 'config', 'docs']) {
      await selectTab(page, tab);
      assert.equal(await page.locator('nav [aria-current=page]').getAttribute('data-tab'), tab);
      assert.equal(await page.locator('.view:visible').count(), 1);
      assert.ok(
        await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
        tab + ' at ' + width,
      );
    }
    const source = page.locator('#doc-source');
    assert.ok((await source.boundingBox())!.height >= 40);
    await page.getByText('Site', { exact: true }).click();
    await page.locator('#web-options').waitFor();
    assert.equal(await source.getAttribute('type'), 'url');
    await page.getByText('Arquivo ou pasta', { exact: true }).click();
    assert.ok(await page.locator('#web-options').isHidden());
    assert.equal(await source.getAttribute('type'), 'text');
    await page.locator('nav [data-tab=docs]').focus();
    await page.keyboard.press('/');
    await page.waitForFunction(() => document.activeElement?.id === 'search-query');
    await page.keyboard.type('parse/path');
    assert.equal(await page.locator('#search-query').inputValue(), 'parse/path');
    await page.locator('#search-query').fill('');
  }
});

test('configuration persists independent API keys and models and presents the ChatGPT login flow', async (t) => {
  const page = await dashboard.page(t);
  const models = [{ id: 'example/model', label: 'Example Model' }];
  await page.route('**/api/providers/*/models', (route) => route.fulfill({ json: { models } }));
  let connected = false;
  let pending = false;
  const pendingState = {
    status: 'pending',
    authorizationUrl: 'https://auth.openai.com/authorize?browser-fixture=1',
  };
  await page.route('**/api/chatgpt/**', (route) => {
    const url = new URL(route.request().url());
    if (url.pathname.endsWith('/login/start')) {
      pending = true;
      return route.fulfill({ json: pendingState });
    }
    if (url.pathname.endsWith('/login/cancel') || url.pathname.endsWith('/logout')) {
      connected = pending = false;
      return route.fulfill({ json: { status: 'disconnected' } });
    }
    if (url.pathname.endsWith('/models')) return route.fulfill({ json: { models } });
    return route.fulfill({
      json: connected
        ? { status: 'connected', plan: 'plus' }
        : pending
          ? pendingState
          : { status: 'disconnected' },
    });
  });
  await page.goto(dashboard.url + '/#config');
  await waitText(page, '#env-path', dashboard.settings);
  await page.fill('#openai-api-key', 'fixture-openai-browser');
  await page.fill('#openrouter-api-key', 'fixture-router-browser');
  await page.fill('#anthropic-api-key', 'fixture-anthropic-browser');
  await page.selectOption('#enrich-provider', 'openrouter');
  await waitText(page, '#models-status', 'Escolha um modelo');
  await page.fill('#enrich-model-id', 'openrouter/custom-model');
  await page.selectOption('#explorer-provider', 'anthropic');
  await page.locator('#explorer-model-id').waitFor();
  await page.fill('#explorer-model-id', 'claude-example');
  await page.click('#btn-save-config');
  await waitText(page, '#config-save-result', 'Configuração salva.');
  const settings = readFileSync(dashboard.settings, 'utf8');
  assert.match(settings, /^OPENAI_API_KEY=fixture-openai-browser$/m);
  assert.match(settings, /^OPENROUTER_API_KEY=fixture-router-browser$/m);
  assert.match(settings, /^ANTHROPIC_API_KEY=fixture-anthropic-browser$/m);
  assert.match(settings, /^CODE_CONTEXT_ANALYSIS_MODEL=openrouter\/custom-model$/m);
  assert.match(settings, /^CODE_CONTEXT_EXPLORER_MODEL=claude-example$/m);
  for (const name of ['openrouter', 'openai', 'anthropic']) {
    assert.equal(await page.inputValue('#' + name + '-api-key'), '');
    assert.equal(
      await page.locator('#' + name + '-api-key').getAttribute('placeholder'),
      'Chave configurada',
    );
    await page.click('#' + name + '-key-test');
    await waitText(page, '#' + name + '-key-status', 'Conexão verificada');
  }
  await page.click('#openai-key-remove');
  await page.click('#btn-save-config');
  await waitText(page, '#config-save-result', 'Configuração salva.');
  assert.doesNotMatch(readFileSync(dashboard.settings, 'utf8'), /^OPENAI_API_KEY=/m);

  await page.click('#btn-chatgpt-connect');
  await page.locator('#chatgpt-auth-url').waitFor();
  assert.equal(await page.locator('#chatgpt-auth-url').getAttribute('href'), pendingState.authorizationUrl);
  await page.click('#btn-chatgpt-cancel');
  await waitText(page, '#chatgpt-state', 'Conta desconectada');
  await page.click('#btn-chatgpt-connect');
  await page.locator('#chatgpt-auth-url').waitFor();
  connected = true;
  await waitText(page, '#chatgpt-state', 'Conectado · plus');
  await page.selectOption('#explorer-provider', 'chatgpt');
  await page.locator('#explorer-model-id-list option[value="example/model"]').waitFor({ state: 'attached' });
  await page.click('#btn-chatgpt-disconnect');
  await waitText(page, '#chatgpt-state', 'Conta desconectada');
});
