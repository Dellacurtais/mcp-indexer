import { serve } from '@hono/node-server';
import { Hono } from 'hono';
import { once } from 'node:events';
import { DEFAULT_DASHBOARD_PORT, DASHBOARD_HOST } from './constants/server.js';
import { DashboardAssets } from './dashboard-assets.js';
import { documentRoutes } from './routes/documentation.js';
import { createDashboardServices } from '../../../bootstrap/dashboard-services.js';
import type { DashboardServices } from './routes/interfaces/dashboard-services.js';
import type { DashboardApplication, DashboardServer, DashboardServerOptions } from './interfaces/server.js';
import { createProviderServices } from '../../../bootstrap/provider-services.js';
import type { DashboardProviders } from './routes/interfaces/provider-services.js';
import { providerRoutes } from './routes/providers.js';
import { chatGptRoutes } from './routes/chatgpt.js';
import { configRoutes } from './routes/config.js';
import { copilotRoutes } from './routes/copilot.js';
import { exploreRoutes } from './routes/explore.js';
import { indexingRoutes } from './routes/indexing.js';
import { projectProfileRoutes } from './routes/project-profiles.js';
import { projectRoutes } from './routes/projects.js';
import { searchRoutes } from './routes/search.js';

export function buildDashboardApp(
  providers: DashboardProviders = createProviderServices(),
  services: DashboardServices = createDashboardServices(),
): DashboardApplication {
  const app = new Hono();
  app.route('/api/docs', documentRoutes(services.collections));
  app.route('/api/projects', projectRoutes(services.projects));
  app.route('/api/projects', projectProfileRoutes(services.profiles));
  app.route('/api/projects', indexingRoutes(services.indexing));
  app.route('/api', providerRoutes(providers.catalog));
  app.route('/api/chatgpt', chatGptRoutes(providers.chatgpt));
  app.route('/api', configRoutes(providers.settings, providers.bedrock));
  app.route('/api', searchRoutes(services.search));
  app.route('/api', copilotRoutes(providers.login, providers.account));
  app.route('/api', exploreRoutes(services.explorer));

  const assets = new DashboardAssets();
  app.get('*', (context) => assets.respond(context.req.path));
  return Object.assign(app, {
    close: async () => {
      await Promise.all([providers.chatgpt.close(), services.close?.()]);
    },
  });
}

export async function startDashboardServer(opts: DashboardServerOptions = {}): Promise<DashboardServer> {
  const application = buildDashboardApp();
  const server = serve({
    fetch: application.fetch,
    hostname: DASHBOARD_HOST,
    port: opts.port ?? DEFAULT_DASHBOARD_PORT,
  });
  if (!server.listening) await once(server, 'listening');
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('Dashboard TCP address unavailable');
  const url = 'http://' + DASHBOARD_HOST + ':' + address.port;
  if (opts.banner !== false) process.stderr.write('[code-context] dashboard: ' + url + '\n');
  return {
    url,
    port: address.port,
    close: async () => {
      try {
        await new Promise<void>((resolve, reject) =>
          server.close((error) => (error ? reject(error) : resolve())),
        );
      } finally {
        await application.close();
      }
    },
  };
}
export type { DashboardServerOptions } from './interfaces/server.js';
