import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { createServer as createHttp2Server } from 'node:http2';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import test from 'node:test';
import { configRoutes } from '../../../src/adapters/inbound/dashboard/routes/config.js';
import { DotenvSettingsFile } from '../../../src/adapters/outbound/config/dotenv-settings-file.js';
import { BedrockModelGateway } from '../../../src/adapters/outbound/llm/bedrock/bedrock-model-gateway.js';
import { ManageSettings } from '../../../src/application/configuration/manage-settings.js';
import { InspectBedrock } from '../../../src/application/providers/bedrock-diagnostics.js';
import { temporaryDirectory } from './utils/temporary-directory.js';

test('Bedrock HTTP routes exercise paginated discovery, cache invalidation, credentials and one-token Converse via the SDK', async (t) => {
  const requests: URL[] = [];
  let fail: 'list' | 'converse' | undefined;
  let prompt: Record<string, unknown> = {};
  const model = 'amazon.nova-lite-v1:0';
  let profileId = 'us.' + model;
  const api = createServer(async (req, res) => {
    const url = new URL(req.url!, 'http://localhost');
    requests.push(url);
    res.setHeader('Content-Type', 'application/json');
    if (fail === 'list' && url.pathname === '/foundation-models') {
      res
        .writeHead(403, { 'x-amzn-errortype': 'AccessDeniedException' })
        .end(JSON.stringify({ message: 'Access denied' }));
    } else if (url.pathname === '/foundation-models') {
      res.end(
        JSON.stringify({
          modelSummaries: [
            { modelId: model, modelName: 'Nova', providerName: 'Amazon', outputModalities: ['TEXT'] },
            { modelId: 'image-only', outputModalities: ['IMAGE'] },
          ],
        }),
      );
    } else if (url.pathname === '/inference-profiles') {
      if (!url.searchParams.get('nextToken'))
        res.end(JSON.stringify({ inferenceProfileSummaries: [], nextToken: 'second' }));
      else
        res.end(
          JSON.stringify({
            inferenceProfileSummaries: [
              {
                inferenceProfileId: profileId,
                status: 'ACTIVE',
                models: [{ modelArn: 'arn:aws:bedrock:us-east-1::foundation-model/' + model }],
              },
            ],
          }),
        );
    } else res.writeHead(404).end('{}');
  });
  api.listen(0, '127.0.0.1');
  await once(api, 'listening');
  t.after(
    () =>
      new Promise<void>((resolve) => {
        api.close(() => resolve());
        api.closeAllConnections();
      }),
  );
  const runtime = createHttp2Server(async (req, res) => {
    const url = new URL(req.url!, 'http://localhost');
    requests.push(url);
    res.setHeader('Content-Type', 'application/json');
    if (!url.pathname.endsWith('/converse')) return res.writeHead(404).end('{}');
    if (fail === 'converse')
      return res
        .writeHead(403, { 'x-amzn-errortype': 'AccessDeniedException' })
        .end(JSON.stringify({ message: 'Access denied' }));
    let body = '';
    for await (const part of req) body += part;
    prompt = JSON.parse(body);
    res.end(
      JSON.stringify({
        usage: { inputTokens: 9, outputTokens: 1 },
        stopReason: 'end_turn',
        output: { message: { role: 'assistant', content: [{ text: 'ok' }] } },
      }),
    );
  });
  runtime.listen(0, '127.0.0.1');
  await once(runtime, 'listening');
  t.after(() => new Promise<void>((resolve) => runtime.close(() => resolve())));
  const services = { AWS_ENDPOINT_URL_BEDROCK: api, AWS_ENDPOINT_URL_BEDROCK_RUNTIME: runtime };
  for (const [name, service] of Object.entries(services)) {
    const endpoint = 'http://127.0.0.1:' + (service.address() as AddressInfo).port;
    const previous = process.env[name];
    process.env[name] = endpoint;
    t.after(() => {
      if (previous === undefined) delete process.env[name];
      else process.env[name] = previous;
    });
  }
  const store = new DotenvSettingsFile(join(temporaryDirectory(t), '.env'), {
    AWS_ACCESS_KEY_ID: 'local-fixture',
    AWS_SECRET_ACCESS_KEY: 'local-fixture-secret',
    AWS_SESSION_TOKEN: 'local-fixture-session',
  });
  const gateway = new BedrockModelGateway();
  const app = configRoutes(
    new ManageSettings(store, gateway),
    new InspectBedrock(store, gateway, 'us-east-1'),
  );
  const get = async () => (await app.request('/models')).json();
  const probe = async (body?: unknown) =>
    (await app.request('/config/test-aws', { method: 'POST', body: JSON.stringify(body) })).json();
  const found = await get();
  assert.equal(found.region, 'us-east-1', JSON.stringify(found));
  assert.deepEqual(
    found.models.map((m: { resolvedId: string }) => m.resolvedId),
    ['us.' + model],
  );
  assert.equal(found.models[0].needsInference, true);
  assert.equal(
    requests.find((url) => url.pathname === '/inference-profiles')?.searchParams.get('type'),
    'SYSTEM_DEFINED',
  );
  const calls = requests.length;
  await get();
  assert.equal(requests.length, calls);
  await app.request('/config', { method: 'POST', body: '{"MCP_INDEX_BUDGET":"1"}' });
  await get();
  assert.ok(requests.length > calls);
  assert.deepEqual(await probe(), { ok: true, stage: 'list-models', modelsFound: 1 });
  const result = await probe({ model, inference: true, secretAccessKey: '<set>' });
  assert.deepEqual(result, {
    ok: true,
    stage: 'converse',
    modelId: 'us.' + model,
    modelsFound: 1,
    inputTokens: 9,
    outputTokens: 1,
  });
  assert.deepEqual(prompt.inferenceConfig, { maxTokens: 1, temperature: 0 });
  profileId = 'global.' + model;
  assert.equal((await probe({ model, inference: true })).modelId, profileId);
  assert.equal((await probe({ model: profileId, inference: true })).modelId, profileId);
  assert.equal(decodeURIComponent(requests.at(-1)!.pathname), '/model/' + profileId + '/converse');
  fail = 'converse';
  const converseError = await probe({ model });
  assert.equal(converseError.stage, 'converse');
  assert.match(converseError.error, /access denied/i);
  fail = 'list';
  const listingError = await probe({ secretAccessKey: 'rotated-test-value' });
  assert.equal(listingError.ok, false);
  assert.equal(listingError.stage, 'list-models');
  gateway.invalidate();
  assert.deepEqual((await get()).models, []);
  assert.equal(
    (await app.request('/config/test-aws', { method: 'POST', body: '{"inference":"invalid"}' })).status,
    400,
  );
});
