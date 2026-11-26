import { serve } from '@hono/node-server';
import { Hono } from 'hono';
import { once } from 'node:events';
import { DEFAULT_DASHBOARD_PORT, DASHBOARD_HOST } from './constants/server.js';
import { DashboardAssets } from './dashboard-assets.js';
import { documentRoutes } from './document-routes.js';
import type { DashboardServer, DashboardServerOptions } from './interfaces/server.js';
import { createProviderServices } from '../../../bootstrap/provider-services.js';
import type { DashboardProviders } from './routes/interfaces/provider-services.js';
import { configRoutes } from './routes/config.js';
import { copilotRoutes } from './routes/copilot.js';
import { exploreApp } from './routes/explore.js';
import { CliIndexProcess } from './indexing/cli-index-process.js';
import { ProjectIndexRuns } from './indexing/project-index-runs.js';
import { projectRoutes } from './routes/projects.js';
import { searchApp } from './routes/search.js';

export function buildDashboardApp(providers: DashboardProviders = createProviderServices()): Hono {
  const app = new Hono();
  app.route('/api/docs', documentRoutes);
  app.route('/api/projects', projectRoutes(new ProjectIndexRuns(new CliIndexProcess())));
  app.route('/api', configRoutes(providers.settings, providers.bedrock));
  app.route('/api', searchApp);
  app.route('/api', copilotRoutes(providers.login, providers.account));
  app.route('/api', exploreApp);

  const assets = new DashboardAssets();
  app.get('*', (context) => assets.respond(context.req.path));
  return app;
}

export async function startDashboardServer(opts: DashboardServerOptions = {}): Promise<DashboardServer> {
  const server = serve({
    fetch: buildDashboardApp().fetch,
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
    close: () =>
      new Promise<void>((resolve, reject) => server.close((error) => (error ? reject(error) : resolve()))),
  };
}
export type { DashboardServerOptions } from './interfaces/server.js';
