import { Hono } from 'hono';
import { HTTPException } from 'hono/http-exception';
import type { CollectionActions } from '../../../../application/ports/interfaces/collections.js';
import { SOURCE_BODY, LINK_BODY, PROFILE_BODY, COLLECTION_SEARCH_BODY } from './constants/documentation.js';
import { httpInteger } from './utils/http-integer.js';
import { jsonBody } from './utils/json-body.js';
import { sameOriginWrite } from './utils/same-origin.js';

export function documentRoutes(collections: CollectionActions): Hono {
  const routes = new Hono();
  routes.onError((error, c) =>
    error instanceof HTTPException ? error.getResponse() : c.json({ error: error.message }, 400),
  );
  routes.use('*', sameOriginWrite);
  routes.get('/', async (c) => c.json(await collections.list()));
  routes.get('/:name', async (c) => c.json(await collections.status(c.req.param('name'))));
  routes.post('/source', async (c) => {
    const { name, source, depth, pages } = await jsonBody(c, SOURCE_BODY);
    return c.json(await collections.add(name, source, depth, pages));
  });
  routes.post('/:name/link', async (c) => {
    const { project, enabled } = await jsonBody(c, LINK_BODY);
    return c.json(await collections.link(c.req.param('name'), project, enabled));
  });
  routes.post('/:name/profile', async (c) => {
    const { profile, ...options } = await jsonBody(c, PROFILE_BODY);
    return c.json(await collections.configure(c.req.param('name'), profile, options));
  });
  routes.post('/:name/index', async (c) => c.json(await collections.index(c.req.param('name'))));
  routes.post('/:name/search', async (c) => {
    const { query, ...options } = await jsonBody(c, COLLECTION_SEARCH_BODY);
    return c.json(await collections.search(c.req.param('name'), query, options));
  });
  routes.get('/:name/read/:id', async (c) => {
    const offset = c.req.query('offset');
    return c.json(
      await collections.read(
        c.req.param('name'),
        c.req.param('id'),
        offset === undefined ? undefined : httpInteger(offset, 'Invalid numeric argument'),
      ),
    );
  });
  return routes;
}
