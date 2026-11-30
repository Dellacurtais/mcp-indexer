import assert from 'node:assert/strict';
import test from 'node:test';
import { createChatProvider } from '../../../src/bootstrap/chat-provider.js';
import { createAnalysisService } from '../../../src/bootstrap/enrichment-provider.js';
import { copilotFixture } from './utils/copilot-fixture.js';

test('Explorer chat and code enrichment use credentials and endpoints from existing provider rows', async (t) => {
  const f = copilotFixture(t);
  f.store.upsertProvider({ id: 'copilot', kind: 'copilot', name: 'Legacy Copilot' });
  f.store.setOAuth({
    provider_id: 'copilot',
    access_token: 'fixture-old-account',
    refresh_token: 'fixture-github',
    expires_at: Date.now() + 180000,
    extra: { endpoints: { api: 'https://fixture.invalid/api' } },
  });
  const fetch = t.mock.method(globalThis, 'fetch', async (url: URL | string, init: RequestInit) => {
    assert.equal(String(url), 'https://fixture.invalid/api/chat/completions');
    assert.equal(new Headers(init.headers).get('authorization'), 'Bearer fixture-old-account');
    return Response.json({
      choices: [
        {
          message: { content: '{"summary":"reads the cache","concepts":["cache"],"layer":"data"}' },
          finish_reason: 'stop',
        },
      ],
      usage: { prompt_tokens: 5, completion_tokens: 2 },
    });
  });
  const chat = createChatProvider(f.store, { kind: 'copilot', model: 'fixture-model' });
  assert.equal((await chat.chat([{ role: 'user', content: 'hello' }])).usage.inputTokens, 5);
  const enrich = createAnalysisService({ kind: 'copilot', model: 'fixture-model', store: f.store });
  assert.ok(enrich);
  assert.equal(
    (await enrich.analyze({ path: 'cache.ts', language: 'typescript', content: 'export const cache = 1;' }))
      .summary,
    'reads the cache',
  );
  assert.equal(fetch.mock.callCount(), 2);
});
