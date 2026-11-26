import { serve } from '@hono/node-server';
import { Hono } from 'hono';
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { join, normalize, sep } from 'node:path';
import { packageRoot } from '../../../bootstrap/utils/package-root.js';
import { MIME, PUBLIC_DIR } from './constants/server.js';
import { documentRoutes } from './document-routes.js';
import type { DashboardServerOptions } from './interfaces/server.js';
import { configApp } from './routes/config.js';
import { copilotApp } from './routes/copilot.js';
import { exploreApp } from './routes/explore.js';
import { projectsApp } from './routes/projects.js';
import { searchApp } from './routes/search.js';

/** Safely serve a file from PUBLIC_DIR, or null if it doesn't exist / escapes. */
async function serveAsset(urlPath: string): Promise<{ body: Buffer; mime: string } | null> {
  // strip leading slash + query/hash, then normalize and guard against traversal
  let rel = urlPath.replace(/^\/+/, '').split('?')[0].split('#')[0];
  if (rel === '') rel = 'index.html';
  const abs = normalize(join(PUBLIC_DIR, rel));
  // prevent path traversal outside PUBLIC_DIR
  if (!abs.startsWith(normalize(PUBLIC_DIR) + sep) && abs !== normalize(PUBLIC_DIR)) return null;
  if (!existsSync(abs)) return null;
  const ext = abs.slice(abs.lastIndexOf('.'));
  const body = await readFile(abs);
  return { body, mime: MIME[ext] ?? 'application/octet-stream' };
}

/** Build (but do not start) the Hono app — exported for testing. */
export function buildDashboardApp(): Hono {
  const app = new Hono();

  app.route('/api/docs', documentRoutes);
  app.get('/browser/utils/docs-panel.js', async (c) =>
    c.body(
      await readFile(
        join(packageRoot(import.meta.url), 'dist/adapters/inbound/dashboard/browser/utils/docs-panel.js'),
        'utf8',
      ),
      200,
      {
        'Content-Type': 'text/javascript; charset=utf-8',
      },
    ),
  );
  app.get('/browser/docs-panel.js', async (c) =>
    c.body(
      await readFile(
        join(packageRoot(import.meta.url), 'dist/adapters/inbound/dashboard/browser/docs-panel.js'),
        'utf8',
      ),
      200,
      {
        'Content-Type': 'text/javascript; charset=utf-8',
      },
    ),
  );
  // API routes
  app.route('/api/projects', projectsApp);
  app.route('/api', configApp); // /api/config, /api/models, /api/config/test-aws
  app.route('/api', searchApp); // /api/search
  app.route('/api', copilotApp); // /api/copilot/*
  app.route('/api', exploreApp); // /api/explore/runs*

  // Static frontend — manual file serving (robust in both dev and built layouts).
  app.get('*', async (c) => {
    const asset = await serveAsset(c.req.path);
    if (asset) {
      return new Response(new Uint8Array(asset.body), { headers: { 'Content-Type': asset.mime } });
    }
    // SPA fallback for unknown non-asset paths
    const html = await serveAsset('/index.html');
    if (html) {
      return new Response(new Uint8Array(html.body), { headers: { 'Content-Type': html.mime } });
    }
    return c.text('dashboard frontend not found — public dir: ' + PUBLIC_DIR, 500);
  });

  return app;
}

/** Start the dashboard server on 127.0.0.1. Returns the http server handle. */
export async function startDashboardServer(opts: DashboardServerOptions = {}): Promise<{
  url: string;
  port: number;
  close: () => Promise<void>;
}> {
  const port = opts.port ?? 8333;
  const app = buildDashboardApp();
  // @hono/node-server types are loose; cast to the shape we need.
  const server = serve({
    fetch: app.fetch,
    hostname: '127.0.0.1', // loopback only — never expose AWS creds on the LAN
    port,
  }) as unknown as { close: (cb?: () => void) => void };

  if (opts.banner !== false) {
    process.stderr.write(`[code-context] dashboard: http://127.0.0.1:${port}\n`);
  }

  return {
    url: `http://127.0.0.1:${port}`,
    port,
    close: () => new Promise<void>((resolve) => server.close(() => resolve())),
  };
}
export type { DashboardServerOptions } from './interfaces/server.js';
