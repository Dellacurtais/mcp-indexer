import { Hono } from 'hono';
import type { ExplorerActions } from '../../../../application/ports/interfaces/explorer.js';
import { httpInteger } from './utils/http-integer.js';

export function exploreRoutes(explorer: ExplorerActions): Hono {
  const routes = new Hono();
  routes.get('/explore/runs', (c) => {
    const project = httpInteger(c.req.query('projectId'), 'projectId required');
    const limit = c.req.query('limit');
    return c.json({
      runs: explorer.list(project, limit === undefined ? undefined : httpInteger(limit, 'bad limit')),
    });
  });
  routes.get('/explore/runs/:id', (c) => {
    const run = explorer.find(httpInteger(c.req.param('id'), 'bad id'));
    return run ? c.json({ run }) : c.json({ error: 'not found' }, 404);
  });
  return routes;
}
