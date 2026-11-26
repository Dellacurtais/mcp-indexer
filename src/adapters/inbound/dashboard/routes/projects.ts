import { Hono } from 'hono';
import path from 'node:path';
import { resolveRoot } from '../../../../bootstrap/workspace.js';
import type { ProjectIndexRuns } from '../indexing/project-index-runs.js';
import type { ProjectSummary, ProjectStatus } from './interfaces/projects.js';
import { projectDatabase } from './utils/project-database.js';

export function projectRoutes(runs: ProjectIndexRuns): Hono {
  const projectsApp = new Hono();
  /** GET /api/projects — every indexed project (read-only). */
  projectsApp.get('/', (c) => {
    const d = projectDatabase();
    try {
      const projects: ProjectSummary[] = d.listProjects().map((p) => ({
        id: p.id,
        name: p.name,
        root_path: p.root_path,
        file_count: p.file_count ?? 0,
        symbol_count: p.symbol_count ?? 0,
        last_indexed: p.last_indexed ?? null,
      }));
      return c.json({ projects });
    } finally {
      d.close();
    }
  });

  /** GET /api/projects/:id/status — coverage + cost snapshot. */
  projectsApp.get('/:id/status', (c) => {
    const id = Number(c.req.param('id'));
    if (!Number.isFinite(id)) return c.json({ error: 'bad id' }, 400);
    const d = projectDatabase();
    try {
      const project = d.getProject(id);
      if (!project) return c.json({ error: 'project not found' }, 404);
      const stats = d.getStats(project.id);
      const coverage = d.getEmbeddingCoverage(project.id);
      const stale = d.countSemanticStale(project.id);
      const cost = d.getCostSummary(project.id);
      return c.json({
        project: { id: project.id, name: project.name, root_path: project.root_path },
        stats: {
          file_count: stats.file_count,
          symbol_count: stats.symbol_count,
          total_lines: stats.total_lines,
          languages: stats.languages,
          last_indexed: stats.last_indexed,
          semantic_stale: stale,
        },
        coverage: {
          files: { embedded: coverage.files_embedded, total: coverage.files_total },
          symbols: { embedded: coverage.symbols_embedded, total: coverage.symbols_total },
          bodies: { embedded: coverage.symbol_bodies_embedded, total: coverage.symbol_bodies_total },
        },
        cost: {
          total_usd: cost.total_cost_usd ?? 0,
          analysis_usd: cost.llm_analysis_cost_usd ?? 0,
        },
      } satisfies ProjectStatus);
    } finally {
      d.close();
    }
  });

  /** POST /api/projects — register a new project folder (does not index). */
  projectsApp.post('/', async (c) => {
    const body = (await c.req.json().catch(() => ({}))) as { rootPath?: string };
    if (!body.rootPath || !body.rootPath.trim()) return c.json({ error: 'rootPath required' }, 400);
    let root: string;
    try {
      root = resolveRoot(body.rootPath.trim());
    } catch (e) {
      return c.json({ error: e instanceof Error ? e.message : String(e) }, 400);
    }
    const d = projectDatabase();
    try {
      const existing = d.getProjectByPath(root);
      const project = existing ?? d.createProject(path.basename(root), root);
      return c.json({
        project: { id: project.id, name: project.name, root_path: project.root_path },
        already_existed: !!existing,
      });
    } finally {
      d.close();
    }
  });

  /** POST /api/projects/:id/index — kick off a child indexing run. */
  projectsApp.post('/:id/index', async (c) => {
    const id = Number(c.req.param('id'));
    if (!Number.isFinite(id)) return c.json({ error: 'bad id' }, 400);
    const body = (await c.req.json().catch(() => ({}))) as { noEmbeddings?: boolean };

    const d = projectDatabase();
    let root: string;
    try {
      const project = d.getProject(id);
      if (!project) return c.json({ error: 'project not found' }, 404);
      root = project.root_path;
    } finally {
      d.close();
    }

    const runId = runs.start(id, root, !!body.noEmbeddings);
    if (!runId) return c.json({ error: 'an indexing run is already active for this project' }, 409);
    return c.json({ runId });
  });

  projectsApp.get(
    '/:id/index/stream',
    (c) =>
      runs.stream(Number(c.req.param('id')), c.req.query('runId') ?? '', c.req.raw.signal) ??
      c.text('run not found', 404),
  );
  return projectsApp;
}
