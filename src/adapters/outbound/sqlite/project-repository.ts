import type { ProjectRepository } from '../../../application/ports/interfaces/projects.js';
import type {
  ProjectDirectory,
  ProjectIdentity,
  ProjectStatus,
  ProjectSummary,
} from '../../../domain/projects/interfaces/catalog.js';
import type { WithIndexDatabase } from './interfaces/index-database.js';
import { projectIdentity } from './utils/project-identity.js';

export class SqliteProjectRepository implements ProjectRepository {
  constructor(private readonly withDatabase: WithIndexDatabase) {}

  list(): ProjectSummary[] {
    return this.withDatabase((db) =>
      db.listProjects().map((p) => ({
        ...projectIdentity(p),
        file_count: p.file_count ?? 0,
        symbol_count: p.symbol_count ?? 0,
        last_indexed: p.last_indexed ?? null,
      })),
    );
  }

  find(id: number): ProjectIdentity | undefined {
    return this.withDatabase((db) => {
      const project = db.getProject(id);
      return project && projectIdentity(project);
    });
  }

  register({ name, root }: ProjectDirectory) {
    return this.withDatabase((db) => {
      const registered = db.getProjectByPath(root);
      if (registered) return { project: projectIdentity(registered), already_existed: true };
      return db.transaction(() => {
        const existing = db.getProjectByPath(root);
        return {
          project: projectIdentity(existing ?? db.createProject(name, root)),
          already_existed: !!existing,
        };
      });
    });
  }

  status(idOrRoot: number | string): ProjectStatus | undefined {
    return this.withDatabase((db) => {
      const project = typeof idOrRoot === 'number' ? db.getProject(idOrRoot) : db.getProjectByPath(idOrRoot);
      if (!project) return;
      const id = project.id;
      const stats = db.getStats(id);
      const coverage = db.getEmbeddingCoverage(id);
      const cost = db.getCostSummary(id);
      return {
        project: projectIdentity(project),
        stats: {
          file_count: stats.file_count,
          symbol_count: stats.symbol_count,
          total_lines: stats.total_lines,
          languages: stats.languages,
          last_indexed: stats.last_indexed,
          semantic_stale: db.countSemanticStale(id),
        },
        coverage: {
          files: { embedded: coverage.files_embedded, total: coverage.files_total },
          symbols: { embedded: coverage.symbols_embedded, total: coverage.symbols_total },
          bodies: { embedded: coverage.symbol_bodies_embedded, total: coverage.symbol_bodies_total },
        },
        cost: { total_usd: cost.total_cost_usd ?? 0, analysis_usd: cost.llm_analysis_cost_usd ?? 0 },
      };
    });
  }
}
