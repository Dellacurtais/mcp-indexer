import { Hono } from 'hono';
import type { ProjectSearchActions } from '../../../../application/ports/interfaces/project-search.js';
import { InvalidProjectInput } from '../../../../domain/projects/invalid-project-input.js';
import { PROJECT_SEARCH_BODY } from './constants/projects.js';
import { jsonBody } from './utils/json-body.js';

export function searchRoutes(search: ProjectSearchActions): Hono {
  const routes = new Hono();
  routes.post('/search', async (c) => {
    const input = await jsonBody(c, PROJECT_SEARCH_BODY);
    try {
      return c.json(await search.search(input));
    } catch (error) {
      if (error instanceof InvalidProjectInput) return c.json({ error: error.message }, 400);
      return c.json({ error: error instanceof Error ? error.message : String(error), results: [] }, 500);
    }
  });
  return routes;
}
