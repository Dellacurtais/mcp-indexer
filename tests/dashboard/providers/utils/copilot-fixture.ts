import type { TestContext } from 'node:test';
import { copilotRoutes } from '../../../../src/adapters/inbound/dashboard/routes/copilot.js';
import { GithubCopilotAuthorization } from '../../../../src/adapters/outbound/llm/copilot/github-authorization.js';
import { GithubCopilotModels } from '../../../../src/adapters/outbound/llm/copilot/copilot-model-directory.js';
import { SqliteCopilotAccount } from '../../../../src/adapters/outbound/sqlite/copilot-account-repository.js';
import { CodeIndexDB } from '../../../../src/adapters/outbound/sqlite/db.js';
import { ProviderStore } from '../../../../src/adapters/outbound/sqlite/provider-store.js';
import { CopilotAccess } from '../../../../src/application/providers/copilot-access.js';
import { CopilotDeviceLogin } from '../../../../src/application/providers/copilot-device-login.js';
import { ManageCopilotAccount } from '../../../../src/application/providers/manage-copilot-account.js';

export function copilotFixture(t: TestContext) {
  const clock = { now: 1000000 };
  const calls: string[] = [];
  const polls: unknown[] = [];
  const upstream = {
    exchangeGate: Promise.resolve(),
    rejectExchange: false,
    invalidStart: false,
    userAvailable: true,
  };
  const http: typeof fetch = async (url) => {
    const path = new URL(String(url)).pathname;
    calls.push(path);
    switch (path) {
      case '/login/device/code':
        return Response.json(
          upstream.invalidStart
            ? {}
            : {
                device_code: 'private-code',
                user_code: 'USER-CODE',
                interval: 1,
                expires_in: 8,
                verification_uri: 'https://github.com/login/device',
              },
        );
      case '/login/oauth/access_token':
        return Response.json(polls.shift() ?? { error: 'authorization_pending' });
      case '/copilot_internal/v2/token':
        await upstream.exchangeGate;
        if (upstream.rejectExchange) return new Response(null, { status: 403 });
        return Response.json({
          token: 'fixture-access',
          expires_at: (clock.now + 120000) / 1000,
          endpoints: { api: 'https://fixture.invalid/api' },
        });
      case '/user':
        return upstream.userAvailable ? Response.json({ login: 'ana' }) : new Response(null, { status: 503 });
      case '/api/models':
        return Response.json({
          data: [
            { id: 'gpt-a', name: 'A' },
            { id: 'gpt-a' },
            { id: 'private', policy: { state: 'disabled' } },
            { id: 'vec', capabilities: { type: 'embeddings' } },
          ],
        });
      default:
        throw Error('Unexpected upstream route ' + path);
    }
  };
  const db = new CodeIndexDB(':memory:');
  t.after(() => db.close());
  const store = new ProviderStore(db.raw());
  const accounts = new SqliteCopilotAccount((fn) => fn(store));
  const auth = new GithubCopilotAuthorization(http);
  let nextId = 0;
  const login = new CopilotDeviceLogin(
    auth,
    accounts,
    () => 'login-' + ++nextId,
    () => clock.now,
  );
  const access = new CopilotAccess(accounts, auth, () => clock.now);
  const account = new ManageCopilotAccount(accounts, access, new GithubCopilotModels(http), () =>
    login.cancelAll(),
  );
  const app = copilotRoutes(login, account);
  const request = (path: string, method = 'GET') => app.request('/copilot/' + path, { method });
  const start = async () => (await request('login/start', 'POST')).json();
  const poll = async (id: string) => (await request('login/status?loginId=' + encodeURIComponent(id))).json();
  return { calls, polls, upstream, clock, db, store, login, access, request, start, poll };
}
