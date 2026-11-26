import { Hono } from 'hono';
import type { ProjectIndexingActions } from '../../../../application/ports/interfaces/project-indexing.js';
import { START_INDEX_BODY } from './constants/projects.js';
import { indexEventStream } from './utils/index-event-stream.js';
import { httpInteger } from './utils/http-integer.js';
import { jsonBody } from './utils/json-body.js';

export function indexingRoutes(indexing: ProjectIndexingActions): Hono {
  const routes = new Hono();
  routes.post('/:id/index', async (c) => {
    const id = httpInteger(c.req.param('id'), 'bad id');
    const body = await jsonBody(c, START_INDEX_BODY);
    const result = indexing.start(id, body.noEmbeddings);
    if (result.status === 'started') return c.json({ runId: result.runId });
    return result.status === 'busy'
      ? c.json({ error: 'an indexing run is already active for this project' }, 409)
      : c.json({ error: 'project not found' }, 404);
  });
  routes.get('/:id/index/stream', (c) => {
    const events = indexing.events(Number(c.req.param('id')), c.req.query('runId') ?? '');
    return events ? indexEventStream(events, c.req.raw.signal) : c.text('run not found', 404);
  });
  return routes;
}
