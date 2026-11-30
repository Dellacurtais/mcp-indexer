import { existsSync, rmSync, writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline';

const state = process.argv[2];
const reply = (id, result) => send({ id, result });
const event = (method, params) => send({ method, params });
const send = (message) => process.stdout.write(JSON.stringify(message) + '\n');
let login;
let rejectedOperations = 0;

createInterface({ input: process.stdin }).on('line', (line) => {
  const { id, method, params, error } = JSON.parse(line);
  if (error && id === 'private-request') rejectedOperations++;
  switch (method) {
    case 'initialize':
      return reply(id, {});
    case 'account/read':
      return reply(id, {
        account: existsSync(state)
          ? { type: 'chatgpt', planType: 'plus', email: 'fixture@example.invalid' }
          : null,
      });
    case 'account/login/start':
      reply(id, {
        type: 'chatgpt',
        loginId: 'oauth-fixture',
        authUrl: 'https://auth.openai.com/authorize?fixture=1',
      });
      login = setTimeout(() => {
        writeFileSync(state, 'fixture', { flag: 'w' });
        event('account/login/completed', { loginId: 'oauth-fixture', success: true });
      }, 550);
      return;
    case 'account/login/cancel':
      clearTimeout(login);
      return reply(id, { status: 'canceled' });
    case 'account/logout':
      rmSync(state, { force: true });
      return reply(id, {});
    case 'model/list':
      return reply(id, {
        data: [{ model: 'fixture-model', displayName: 'Fixture Model' }],
        nextCursor: null,
      });
    case 'thread/start':
      if (params.approvalPolicy !== 'never' || params.sandbox !== 'read-only' || !params.ephemeral)
        throw Error('Missing isolated thread parameters');
      send({ id: 'private-request', method: 'item/permissions/requestApproval', params: {} });
      return reply(id, { thread: { id: 'thread-a' } });
    case 'turn/start': {
      if (rejectedOperations !== 1) throw Error('An unsolicited server request was not rejected');
      const messages = JSON.parse(params.input[0].text).messages;
      const text = params.outputSchema
        ? '{"text":"","tool":"search","argumentsJson":"{\\"query\\":\\"restoreCache\\"}"}'
        : 'Found it in ' + messages.at(-1).content + '.';
      reply(id, { turn: { id: 'turn-a', status: 'inProgress' } });
      event('item/completed', {
        threadId: 'thread-a',
        turnId: 'turn-a',
        item: { type: 'agentMessage', text },
      });
      event('thread/tokenUsage/updated', {
        threadId: 'thread-a',
        tokenUsage: { total: { inputTokens: 100, outputTokens: 25, cachedInputTokens: 5 } },
      });
      event('turn/completed', { threadId: 'thread-a', turn: { id: 'turn-a', status: 'completed' } });
      return;
    }
  }
});
