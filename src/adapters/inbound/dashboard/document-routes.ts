import { Hono } from 'hono';
import { projectFor, withRag } from '../../../bootstrap/documentation.js';
import type { SearchMode } from '../../../domain/retrieval/profiles.js';
import { bounded } from '../../../domain/retrieval/utils/text.js';
export const documentRoutes = new Hono();
documentRoutes.onError((err, c) => c.json({ error: err.message }, 400));
documentRoutes.use('*', async (c, next) => {
  const origin = c.req.header('Origin');
  if (c.req.method !== 'GET' && origin && new URL(origin).origin !== new URL(c.req.url).origin)
    return c.json({ error: 'Origin mismatch' }, 403);
  await next();
});
documentRoutes.get('/', async (c) => c.json(await withRag((r) => r.documents.collections())));
documentRoutes.get('/:name', async (c) =>
  c.json(
    await withRag((r) => {
      const name = c.req.param('name'),
        col = r.documents.require(name);
      return {
        collection: col,
        sources: r.documents.sources(col.id),
        passages: r.documents.count(col.id),
        active: r.semantic.store.active(`docs:${col.id}`),
        profile: r.semantic.store.profile(`docs:${col.id}`),
      };
    }),
  ),
);
documentRoutes.post('/source', async (c) => {
  const b = await c.req.json();
  return c.json(await withRag((r) => r.add(String(b.name ?? ''), String(b.source ?? ''), b.depth, b.pages)));
});
documentRoutes.post('/:name/link', async (c) => {
  const b = await c.req.json();
  return c.json(
    await withRag((r, db) => {
      const col = r.documents.require(c.req.param('name')),
        project = projectFor(db, String(b.project ?? ''));
      r.documents.link(col.id, project.id, b.enabled !== false);
      return { project: project.name, linked: b.enabled !== false };
    }),
  );
});
documentRoutes.post('/:name/profile', async (c) => {
  const b = await c.req.json();
  return c.json(
    await withRag((r) =>
      r.configure(`docs:${r.documents.require(c.req.param('name')).id}`, String(b.profile), b),
    ),
  );
});
documentRoutes.post('/:name/index', async (c) => {
  const name = c.req.param('name');
  return c.json(await withRag((r) => r.ingest.execute(r.documents.require(name))));
});
documentRoutes.post('/:name/search', async (c) => {
  const b = await c.req.json();
  return c.json(
    await withRag((r) =>
      r.query.search({ collection: c.req.param('name') }, String(b.query ?? ''), {
        limit: bounded(b.limit, 5, 30),
        mode: b.mode as SearchMode,
      }),
    ),
  );
});
documentRoutes.get('/:name/read/:id', async (c) =>
  c.json(
    await withRag((r) =>
      r.query.read(
        { collection: c.req.param('name') },
        c.req.param('id'),
        Number(c.req.query('offset') ?? 0),
      ),
    ),
  ),
);
