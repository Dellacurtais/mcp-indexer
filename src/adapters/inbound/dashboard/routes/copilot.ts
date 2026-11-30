import { Hono } from 'hono';
import type {
  CopilotAccountActions,
  CopilotDeviceFlow,
} from '../../../../application/ports/interfaces/copilot.js';

export function copilotRoutes(login: CopilotDeviceFlow, account: CopilotAccountActions): Hono {
  const routes = new Hono();
  routes.post('/copilot/login/start', async (c) => c.json(await login.start()));
  routes.get('/copilot/login/status', async (c) => {
    const result = await login.poll(c.req.query('loginId') ?? '');
    return c.json(result, result.status === 'unknown' ? 404 : 200);
  });
  routes.get('/copilot/status', (c) => c.json(account.status()));
  routes.post('/copilot/logout', (c) => c.json(account.logout()));
  routes.get('/copilot/models', async (c) => c.json(await account.models()));
  return routes;
}
