import { Hono } from 'hono';
import { disposeIndexerProcessResources } from '../../../../bootstrap/indexing/dispose.js';
import { openProject } from '../../../../bootstrap/workspace.js';
import type { SearchHit } from './interfaces/search.js';

export const searchApp = new Hono();

searchApp.post('/search', async (c) => {
  const body = (await c.req.json().catch(() => ({}))) as {
    projectId?: number;
    rootPath?: string;
    query?: string;
    mode?: 'auto' | 'fts' | 'vector' | 'hybrid';
    type?: 'files' | 'symbols' | 'all';
    limit?: number;
  };

  if (!body.query || !body.query.trim()) return c.json({ error: 'query required' }, 400);

  // Resolve the project: by id lookup of its root, or by explicit rootPath.
  let root: string | undefined = body.rootPath;
  if (!root && body.projectId !== undefined) {
    const { CodeIndexDB } = await import('../../../outbound/sqlite/db.js');
    const { loadConfig } = await import('../../../outbound/config/config.js');
    const d = new CodeIndexDB(loadConfig().dbPath);
    try {
      const p = d.getProject(Number(body.projectId));
      root = p?.root_path;
    } finally {
      d.close();
    }
  }
  if (!root) return c.json({ error: 'projectId or rootPath required' }, 400);

  let resolvedRoot: string;
  try {
    const { resolveRoot } = await import('../../../../bootstrap/workspace.js');
    resolvedRoot = resolveRoot(root);
  } catch (e) {
    return c.json({ error: e instanceof Error ? e.message : String(e) }, 400);
  }

  const opened = openProject(resolvedRoot, {});
  try {
    if ((opened.db.getStats(opened.project.id).file_count ?? 0) === 0) {
      return c.json({ error: 'project not indexed yet', results: [] as SearchHit[] });
    }
    const raw = await opened.ctx.hybridSearch.search(opened.project.id, opened.project.name, body.query, {
      mode: body.mode ?? 'auto',
      type: body.type ?? 'all',
      limit: Math.max(1, Math.min(body.limit ?? 15, 50)),
    });
    const results: SearchHit[] = raw.map((r) => ({
      type: r.type as 'file' | 'symbol',
      score: r.score,
      data: r.data as unknown as Record<string, unknown>,
    }));
    return c.json({ results, project: opened.project.name });
  } catch (e) {
    return c.json({ error: e instanceof Error ? e.message : String(e), results: [] as SearchHit[] }, 500);
  } finally {
    try {
      await disposeIndexerProcessResources();
    } catch {
      /* ignore */
    }
    opened.db.close();
  }
});
