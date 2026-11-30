import { Hono } from 'hono';
import type { ProjectActions } from '../../../../application/ports/interfaces/projects.js';
import { InvalidProjectInput } from '../../../../domain/projects/invalid-project-input.js';
import { REGISTER_PROJECT_BODY } from './constants/projects.js';
import { httpInteger } from './utils/http-integer.js';
import { jsonBody } from './utils/json-body.js';

export function projectRoutes(projects: ProjectActions): Hono {
  const routes = new Hono();
  routes.get('/', (c) => c.json({ projects: projects.list() }));
  routes.get('/:id/status', (c) => {
    const status = projects.status(httpInteger(c.req.param('id'), 'bad id'));
    return status ? c.json(status) : c.json({ error: 'project not found' }, 404);
  });
  routes.post('/', async (c) => {
    const { rootPath } = await jsonBody(c, REGISTER_PROJECT_BODY);
    try {
      return c.json(projects.register(rootPath));
    } catch (error) {
      if (error instanceof InvalidProjectInput) return c.json({ error: error.message }, 400);
      throw error;
    }
  });
  return routes;
}
