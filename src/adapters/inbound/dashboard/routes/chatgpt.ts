import { Hono } from 'hono';
import type { ChatGptAccountActions } from '../../../../application/ports/interfaces/chatgpt-account.js';
import { sameOriginWrite } from './utils/same-origin.js';

export function chatGptRoutes(account: ChatGptAccountActions): Hono {
  const routes = new Hono();
  routes.use('*', sameOriginWrite);
  routes.use('*', async (c, next) => {
    c.header('Cache-Control', 'no-store');
    await next();
  });
  routes.get('/status', async (c) => c.json(await account.status()));
  routes.get('/models', async (c) => c.json(await account.models()));
  routes.post('/login/start', async (c) => c.json(await account.start()));
  routes.post('/login/cancel', async (c) => c.json(await account.cancel()));
  routes.post('/logout', async (c) => c.json(await account.logout()));
  return routes;
}
