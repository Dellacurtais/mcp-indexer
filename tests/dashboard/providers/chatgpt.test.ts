import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { join } from 'node:path';
import test from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { chatGptRoutes } from '../../../src/adapters/inbound/dashboard/routes/chatgpt.js';
import { CodexAccountSession } from '../../../src/adapters/outbound/llm/codex/codex-account-session.js';
import { CodexChatProvider } from '../../../src/adapters/outbound/llm/codex/codex-chat-provider.js';
import { CodexRpc } from '../../../src/adapters/outbound/llm/codex/codex-rpc.js';
import { ManageChatGptAccount } from '../../../src/application/providers/manage-chatgpt-account.js';
import { temporaryDirectory } from './utils/temporary-directory.js';

test(
  'ChatGPT uses the Codex RPC handshake, isolated account lifecycle and tool results',
  { timeout: 15000 },
  async (t) => {
    const cwd = temporaryDirectory(t);
    const state = join(cwd, 'signed-in');
    let sessions = 0;
    async function open() {
      sessions++;
      const script = fileURLToPath(new URL('./fixtures/codex-server.mjs', import.meta.url));
      const rpc = new CodexRpc(
        spawn(process.execPath, [script, state], { cwd, windowsHide: true, stdio: 'pipe' }),
      );
      await rpc.request('initialize', { clientInfo: { name: 'fixture', version: '0.1.0' } });
      rpc.notify('initialized');
      return rpc;
    }
    const connect = () => open().then((rpc) => new CodexAccountSession(rpc));
    const account = new ManageChatGptAccount(connect);
    t.after(() => account.close());
    const app = chatGptRoutes(account);
    const post = (path: string, origin?: string) =>
      app.request(path, { method: 'POST', headers: origin ? { Origin: origin } : {} });
    assert.equal((await post('/login/start', 'https://other.invalid')).status, 403);
    assert.equal(sessions, 0);
    assert.deepEqual(await (await app.request('/status')).json(), { status: 'disconnected' });
    const attempts = await Promise.all([post('/login/start'), post('/login/start')]);
    const [first, second] = await Promise.all(attempts.map((response) => response.json()));
    assert.equal(attempts[0].headers.get('Cache-Control'), 'no-store');
    assert.deepEqual(first, {
      status: 'pending',
      authorizationUrl: 'https://auth.openai.com/authorize?fixture=1',
    });
    assert.deepEqual(first, second);
    assert.equal(sessions, 2);
    assert.deepEqual(await (await post('/login/cancel')).json(), { status: 'disconnected' });
    await post('/login/start');
    const accepted: Awaited<ReturnType<typeof account.status>>[] = [];
    for (let i = 0; i < 30; i++) {
      const status = await account.status();
      if (status.status === 'connected') {
        accepted.push(status);
        break;
      }
      await delay(80);
    }
    assert.deepEqual(accepted, [{ status: 'connected', plan: 'plus' }]);
    assert.deepEqual(
      (await account.models()).models.map((model) => model.id),
      ['fixture-model'],
    );
    const provider = new CodexChatProvider({ cwd, open }, 'fixture-model');
    const prompt = { role: 'user', content: 'Find the restoreCache symbol.' } as const;
    const firstTurn = await provider.chat([prompt], {
      tools: [{ name: 'search', description: 'Find code', parameters: {} }],
    });
    assert.equal(firstTurn.finishReason, 'tool_calls');
    assert.deepEqual(firstTurn.toolCalls?.[0].arguments, { query: 'restoreCache' });
    assert.equal(firstTurn.usage.inputTokens, 100);
    const final = await provider.chat([
      prompt,
      { role: 'assistant', content: '', toolCalls: firstTurn.toolCalls },
      { role: 'tool', toolCallId: firstTurn.toolCalls?.[0].id, content: 'cache.ts:2' },
    ]);
    assert.equal(final.text, 'Found it in cache.ts:2.');
    assert.deepEqual(await account.logout(), { status: 'disconnected' });
    await assert.rejects(provider.chat([prompt]), /Conecte a conta ChatGPT/);
  },
);
