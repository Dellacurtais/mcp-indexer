import { Hono } from 'hono';
import { HTTPException } from 'hono/http-exception';
import type { ProjectProfileActions } from '../../../../application/ports/interfaces/project-profile.js';
import { PROFILE_BODY } from './constants/documentation.js';
import { httpInteger } from './utils/http-integer.js';
import { jsonBody } from './utils/json-body.js';
import { sameOriginWrite } from './utils/same-origin.js';

export function projectProfileRoutes(profiles: ProjectProfileActions): Hono {
  const routes = new Hono();
  routes.onError((error, c) =>
    error instanceof HTTPException ? error.getResponse() : c.json({ error: error.message }, 400),
  );
  routes.get('/:id/profile', async (c) => {
    const status = await profiles.read(httpInteger(c.req.param('id'), 'ID inválido'));
    return status ? c.json(status) : c.json({ error: 'Projeto não encontrado.' }, 404);
  });
  routes.post('/:id/profile', sameOriginWrite, async (c) => {
    const id = httpInteger(c.req.param('id'), 'ID inválido');
    const { profile, ...options } = await jsonBody(c, PROFILE_BODY);
    const saved = await profiles.configure(id, profile, options);
    return saved ? c.json(saved) : c.json({ error: 'Projeto não encontrado.' }, 404);
  });
  return routes;
}
