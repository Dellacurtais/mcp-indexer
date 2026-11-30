import { Hono } from 'hono';
import type { ProviderCatalog } from '../../../../application/ports/interfaces/provider-catalog.js';
import { isApiChatProvider } from '../../../../domain/providers/utils/chat-providers.js';

export function providerRoutes(catalog: ProviderCatalog): Hono {
  const routes = new Hono();
  routes.get('/providers/:provider/models', async (c) => {
    c.header('Cache-Control', 'no-store');
    const provider = c.req.param('provider');
    return isApiChatProvider(provider)
      ? c.json(await catalog.models(provider))
      : c.json({ error: 'Provedor desconhecido.' }, 404);
  });
  return routes;
}
