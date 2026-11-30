import assert from 'node:assert/strict';
import test from 'node:test';
import { ProviderApiTransport } from '../../../src/adapters/outbound/llm/api/api-transport.js';
import { OpenAiChatProvider } from '../../../src/adapters/outbound/llm/api/openai-chat.js';
import { AnthropicChatProvider } from '../../../src/adapters/outbound/llm/api/anthropic-chat.js';
import { OpenRouterChatProvider } from '../../../src/adapters/outbound/llm/api/openrouter-chat.js';
import { ApiModelCatalog } from '../../../src/adapters/outbound/llm/api/model-catalog.js';
import { resolveExplorerTarget } from '../../../src/adapters/outbound/config/explorer-target.js';
import type { ChatMessage, ToolSpec } from '../../../src/application/ports/interfaces/chat-provider.js';
import type { ApiChatProviderId } from '../../../src/domain/providers/interfaces/chat-providers.js';

const keys = {
  OPENROUTER_API_KEY: 'router-fixture',
  OPENAI_API_KEY: 'openai-fixture',
  ANTHROPIC_API_KEY: 'anthropic-fixture',
};
const read: ToolSpec = {
  name: 'search',
  description: 'Search project symbols',
  parameters: { type: 'object' },
};
const transcript: ChatMessage[] = [
  { role: 'system', content: 'Find the origin of the value.' },
  { role: 'user', content: 'Which symbol sets cache TTL?' },
  {
    role: 'assistant',
    content: '',
    toolCalls: [
      { id: 'call_1', name: 'search', arguments: { query: 'TTL' } },
      { id: 'call_2', name: 'search', arguments: { query: 'cache' } },
    ],
  },
  { role: 'tool', toolCallId: 'call_1', name: 'search', content: 'src/cache.ts:4' },
  { role: 'tool', toolCallId: 'call_2', name: 'search', content: 'cacheTTL' },
];

test('OpenAI Responses and OpenRouter Chat Completions preserve function IDs and use separate keys', async () => {
  const reasoning = { type: 'reasoning', id: 'rs_fixture', encrypted_content: 'opaque-fixture', summary: [] };
  const followUp = {
    type: 'function_call',
    call_id: 'call_3',
    name: 'search',
    arguments: '{"query":"cacheTTL"}',
  };
  let requestCount = 0;
  const openai = new ProviderApiTransport('openai', keys, async (url, init) => {
    assert.equal(url, 'https://api.openai.com/v1/responses');
    assert.equal(new Headers(init?.headers).get('authorization'), 'Bearer openai-fixture');
    const body = JSON.parse(String(init?.body));
    assert.equal(body.store, false);
    if (requestCount++ === 1) {
      assert.deepEqual(body.input.slice(-3), [
        reasoning,
        followUp,
        { type: 'function_call_output', call_id: 'call_3', output: 'cache.ts:4' },
      ]);
      return Response.json({
        status: 'completed',
        output: [{ type: 'message', content: [{ type: 'output_text', text: 'Found it.' }] }],
      });
    }
    assert.deepEqual(body.include, ['reasoning.encrypted_content']);
    assert.equal(body.model, 'gpt-4.1-mini');
    assert.deepEqual(body.input.at(-1), {
      type: 'function_call_output',
      call_id: 'call_2',
      output: 'cacheTTL',
    });
    assert.deepEqual(body.tools[0], {
      type: 'function',
      name: read.name,
      description: read.description,
      parameters: read.parameters,
      strict: false,
    });
    return Response.json({
      status: 'completed',
      output: [reasoning, followUp],
      usage: { input_tokens: 40, output_tokens: 4, input_tokens_details: { cached_tokens: 10 } },
    });
  });
  const sdk = await new OpenAiChatProvider(openai).chat(transcript, { tools: [read] });
  assert.deepEqual(sdk.toolCalls, [{ id: 'call_3', name: 'search', arguments: { query: 'cacheTTL' } }]);
  assert.equal(sdk.usage.cachedInputTokens, 10);
  const confirmed = await new OpenAiChatProvider(openai).chat([
    ...transcript,
    { role: 'assistant', content: sdk.text, toolCalls: sdk.toolCalls, providerContext: sdk.providerContext },
    { role: 'tool', toolCallId: 'call_3', content: 'cache.ts:4' },
  ]);
  assert.equal(confirmed.text, 'Found it.');
  const router = new ProviderApiTransport('openrouter', keys, async (url, init) => {
    assert.equal(url, 'https://openrouter.ai/api/v1/chat/completions');
    assert.equal(new Headers(init?.headers).get('authorization'), 'Bearer router-fixture');
    const body = JSON.parse(String(init?.body));
    assert.equal(body.model, 'vendor/selected-model');
    assert.equal(body.max_tokens, 80);
    assert.equal(body.messages.at(-1).tool_call_id, 'call_2');
    assert.equal(body.tools[0].function.name, 'search');
    return Response.json({
      choices: [{ finish_reason: 'stop', message: { content: 'cacheTTL in src/cache.ts.' } }],
    });
  });
  const routed = await new OpenRouterChatProvider(router, 'vendor/selected-model').chat(transcript, {
    tools: [read],
    maxTokens: 80,
  });
  assert.equal(routed.text, 'cacheTTL in src/cache.ts.');
  assert.equal(routed.finishReason, 'stop');
});

test('Anthropic Messages merges consecutive tool results and counts cached input', async () => {
  const api = new ProviderApiTransport('anthropic', keys, async (url, init) => {
    assert.equal(url, 'https://api.anthropic.com/v1/messages');
    const headers = new Headers(init?.headers);
    assert.equal(headers.get('x-api-key'), 'anthropic-fixture');
    assert.equal(headers.get('anthropic-version'), '2023-06-01');
    assert.equal(headers.has('authorization'), false);
    const body = JSON.parse(String(init?.body));
    assert.equal(body.system, transcript[0].content);
    assert.equal(body.messages[1].role, 'assistant');
    assert.deepEqual(
      body.messages[2].content.map((part: { tool_use_id: string }) => part.tool_use_id),
      ['call_1', 'call_2'],
    );
    assert.deepEqual(body.tools[0].input_schema, read.parameters);
    return Response.json({
      stop_reason: 'tool_use',
      content: [{ type: 'tool_use', id: 'toolu_1', name: 'search', input: { query: 'cacheTTL' } }],
      usage: {
        input_tokens: 40,
        cache_creation_input_tokens: 15,
        cache_read_input_tokens: 5,
        output_tokens: 12,
      },
    });
  });
  const result = await new AnthropicChatProvider(api).chat(transcript, { tools: [read] });
  assert.deepEqual(result.toolCalls, [{ id: 'toolu_1', name: 'search', arguments: { query: 'cacheTTL' } }]);
  assert.deepEqual(result.usage, { inputTokens: 60, outputTokens: 12, cachedInputTokens: 5 });
});

test('catalogs verify authentication, paginate Anthropic and keep provider response secrets out of errors', async () => {
  const seen: string[] = [];
  const catalog = new ApiModelCatalog(
    (kind: ApiChatProviderId) =>
      new ProviderApiTransport(kind, keys, async (url) => {
        const parsed = new URL(String(url));
        seen.push(parsed.pathname + parsed.search);
        if (parsed.pathname.endsWith('/key'))
          return new Response('router-fixture should not be echoed', { status: 401 });
        if (parsed.searchParams.has('after_id'))
          return Response.json({ data: [{ id: 'claude-second' }], has_more: false });
        return Response.json({
          data: [{ id: 'claude-first', display_name: 'First' }],
          has_more: true,
          last_id: 'claude-first',
        });
      }),
  );
  const router = await catalog.models('openrouter');
  assert.match(router.error!, /401/);
  assert.doesNotMatch(router.error!, /router-fixture/);
  const anthropic = await catalog.models('anthropic');
  assert.deepEqual(
    anthropic.models.map((model) => model.id),
    ['claude-first', 'claude-second'],
  );
  assert.deepEqual(seen, [
    '/api/v1/key',
    '/v1/models?limit=100',
    '/v1/models?limit=100&after_id=claude-first',
  ]);
  await assert.rejects(new ProviderApiTransport('openai', {}).request('/models'), /OPENAI_API_KEY/);
  assert.deepEqual(
    resolveExplorerTarget({
      CODE_CONTEXT_ANALYSIS: 'openrouter',
      CODE_CONTEXT_ANALYSIS_MODEL: 'vendor/enrich',
      CODE_CONTEXT_EXPLORER_MODEL: 'vendor/explorer',
    }),
    { kind: 'openrouter', model: 'vendor/explorer', inference: false },
  );
});

test('public CLI runtime selects API adapters and all calls reuse the analysis provider', async (t) => {
  const { createAnalysisService } = await import('../../../src/bootstrap/enrichment-provider.js');
  const set = { ...keys };
  const snapshot = Object.fromEntries(Object.keys(set).map((k) => [k, process.env[k]]));
  Object.assign(process.env, set);
  t.after(() => {
    for (const [name, value] of Object.entries(snapshot)) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  });
  const json = JSON.stringify({ summary: 'Restores cache entries.', concepts: ['cache'], layer: 'unknown' });
  const request = t.mock.method(globalThis, 'fetch', async (url: string | URL | Request) => {
    const { hostname } = new URL(String(url));
    if (hostname === 'api.openai.com')
      return Response.json({
        status: 'completed',
        output: [{ type: 'message', content: [{ type: 'output_text', text: json }] }],
      });
    if (hostname === 'api.anthropic.com')
      return Response.json({ stop_reason: 'end_turn', content: [{ type: 'text', text: json }] });
    return Response.json({ choices: [{ finish_reason: 'stop', message: { content: json } }] });
  });
  for (const kind of ['openai', 'openrouter', 'anthropic']) {
    const analysis = createAnalysisService({ kind });
    assert.ok(analysis);
    assert.equal(
      (
        await analysis.analyze({
          path: 'src/cache.ts',
          language: 'typescript',
          content: 'const cache = new Map();',
        })
      ).summary,
      'Restores cache entries.',
    );
  }
  assert.equal(request.mock.callCount(), 3);
});
