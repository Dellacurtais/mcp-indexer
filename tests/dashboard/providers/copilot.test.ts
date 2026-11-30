import assert from 'node:assert/strict';
import test from 'node:test';
import { runLoginCopilot } from '../../../src/adapters/inbound/cli/commands/login.js';
import { copilotFixture } from './utils/copilot-fixture.js';

test('Copilot HTTP implements the device flow, public catalog and account over the existing SQLite schema', async (t) => {
  const f = copilotFixture(t);
  assert.deepEqual(await (await f.request('status')).json(), { connected: false, login: null });
  assert.deepEqual(await (await f.request('models')).json(), { models: [], error: 'not connected' });
  f.store.upsertProvider({
    id: 'copilot',
    kind: 'copilot',
    name: 'Legacy',
    enabled: false,
    use_for_coder: false,
    base_url: 'https://fixture.invalid/custom',
    extra: { existing: 'keep' },
  });
  const start = await f.start();
  assert.deepEqual(start, {
    loginId: 'login-1',
    user_code: 'USER-CODE',
    verification_uri: 'https://github.com/login/device',
    interval: 1,
    expires_in: 8,
  });
  f.polls.push(
    { error: 'authorization_pending' },
    { error: 'slow_down', interval: 6 },
    { access_token: 'fixture-github', scope: 'read:user' },
  );
  assert.deepEqual(await f.poll(start.loginId), { status: 'pending' });
  assert.deepEqual(await f.poll(start.loginId), { status: 'pending', interval: 6 });
  const [first, second] = await Promise.all([f.poll(start.loginId), f.poll(start.loginId)]);
  assert.deepEqual(first, { status: 'connected', login: 'ana' });
  assert.deepEqual(second, first);
  assert.equal(f.calls.filter((path) => path === '/copilot_internal/v2/token').length, 1);
  assert.equal(f.store.getOAuth('copilot')?.refresh_token, 'fixture-github');
  assert.equal(f.store.getOAuth('copilot')?.access_token, 'fixture-access');
  assert.deepEqual(await (await f.request('status')).json(), { connected: true, login: 'ana' });
  const catalog = await (await f.request('models')).json();
  assert.deepEqual(catalog, {
    models: [
      {
        id: 'gpt-a',
        label: 'A',
        provider: 'GitHub Copilot',
        needsInference: false,
        resolvedId: 'gpt-a',
        supportsStream: true,
        price: { inPerMTok: 0, outPerMTok: 0 },
      },
    ],
  });
  assert.equal((await f.request('login/status?loginId=' + start.loginId)).status, 404);
  assert.deepEqual(await (await f.request('logout', 'POST')).json(), { connected: false });
  assert.equal(f.store.getOAuth('copilot'), null);
  const disconnected = f.store.getProvider('copilot');
  assert.equal(disconnected?.enabled, false);
  assert.equal(disconnected?.use_for_coder, false);
  assert.equal(disconnected?.base_url, 'https://fixture.invalid/custom');
  assert.equal(disconnected?.extra.existing, 'keep');
});

test('unknown, denied and expired device sessions preserve HTTP and payload semantics', async (t) => {
  const f = copilotFixture(t);
  const missing = await f.request('login/status');
  assert.equal(missing.status, 404);
  assert.deepEqual(await missing.json(), { status: 'unknown' });
  f.upstream.invalidStart = true;
  assert.match((await f.start()).error, /invalid/i);
  f.upstream.invalidStart = false;
  const expired = await f.start();
  f.clock.now += expired.expires_in * 1000;
  assert.deepEqual(await f.poll(expired.loginId), { status: 'expired' });
  assert.deepEqual(await f.poll(expired.loginId), { status: 'unknown' });
  f.polls.push({ error: 'access_denied' });
  assert.deepEqual(await f.poll((await f.start()).loginId), { status: 'expired' });
});

test('exchange and storage can be retried after authorization, without leaving a partially enabled provider', async (t) => {
  const f = copilotFixture(t);
  const { loginId } = await f.start();
  f.polls.push({ access_token: 'fixture-github' });
  f.upstream.rejectExchange = true;
  assert.equal((await f.poll(loginId)).status, 'error');
  f.upstream.rejectExchange = false;
  f.db
    .raw()
    .exec(
      "CREATE TRIGGER fail_login BEFORE INSERT ON oauth_tokens BEGIN SELECT RAISE(ABORT, 'test rollback'); END",
    );
  assert.match((await f.poll(loginId)).error, /test rollback/);
  assert.equal(f.store.getProvider('copilot'), null);
  assert.equal(f.store.getOAuth('copilot'), null);
  f.db.raw().exec('DROP TRIGGER fail_login');
  f.upstream.userAvailable = false;
  assert.deepEqual(await f.poll(loginId), { status: 'connected', login: null });
  assert.equal(f.calls.filter((path) => path === '/login/oauth/access_token').length, 1);
});

test('a late token exchange cannot reconnect an account after logout, including when refreshing a stored token', async (t) => {
  const f = copilotFixture(t);
  const { loginId } = await f.start();
  f.polls.push({ access_token: 'fixture-github' });
  let release!: () => void;
  f.upstream.exchangeGate = new Promise<void>((resolve) => {
    release = resolve;
  });
  const active = f.poll(loginId);
  while (!f.calls.includes('/copilot_internal/v2/token'))
    await new Promise((resolve) => setImmediate(resolve));
  await f.request('logout', 'POST');
  release();
  assert.deepEqual(await active, { status: 'unknown' });
  assert.equal(f.store.getOAuth('copilot'), null);

  f.store.upsertProvider({ id: 'copilot', kind: 'copilot', name: 'Legacy account' });
  f.store.setOAuth({
    provider_id: 'copilot',
    access_token: 'legacy-access',
    refresh_token: 'legacy-github',
    expires_at: f.clock.now,
    scope: 'scope',
    extra: { login: 'ana' },
  });
  f.upstream.exchangeGate = new Promise<void>((resolve) => {
    release = resolve;
  });
  const refreshing = f.access.current();
  await f.request('logout', 'POST');
  release();
  assert.equal(await refreshing, null);
  assert.equal(f.store.getOAuth('copilot'), null);
});

test('CLI login produces the same durable account consumed by the dashboard', async (t) => {
  const f = copilotFixture(t);
  f.polls.push({ access_token: 'fixture-github' });
  await runLoginCopilot(f.login);
  assert.deepEqual(await (await f.request('status')).json(), { connected: true, login: 'ana' });
  f.clock.now += 115000;
  assert.equal((await (await f.request('models')).json()).models[0].id, 'gpt-a');
  const renewed = f.store.getOAuth('copilot');
  assert.equal(renewed?.expires_at, f.clock.now + 120000);
  assert.equal(renewed?.extra.login, 'ana');
});
