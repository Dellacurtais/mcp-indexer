import { Hono } from 'hono';
import type {
  BedrockDiagnostics,
  SettingsActions,
} from '../../../../application/ports/interfaces/provider-configuration.js';
import { BEDROCK_TEST_BODY, SETTINGS_BODY } from './constants/configuration.js';
import { sameOriginWrite } from './utils/same-origin.js';
import { jsonBody } from './utils/json-body.js';

export function configRoutes(settings: SettingsActions, bedrock: BedrockDiagnostics): Hono {
  const routes = new Hono();
  routes.use('/config', sameOriginWrite);
  routes.use('/config/*', sameOriginWrite);
  routes.get('/config', (c) => {
    c.header('Cache-Control', 'no-store');
    return c.json(settings.read());
  });
  routes.post('/config', async (c) => c.json(await settings.save(await jsonBody(c, SETTINGS_BODY))));
  routes.get('/models', async (c) => c.json(await bedrock.models()));
  routes.post('/config/test-aws', async (c) =>
    c.json(await bedrock.test(await jsonBody(c, BEDROCK_TEST_BODY))),
  );
  return routes;
}
