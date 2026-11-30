import type {
  Project,
  DBFile,
  DBSymbol,
  DBFileDependency,
  DBFileDependent,
  DBSymbolReference,
  DBSymbolRelation,
  ProjectStats,
  SnapshotCategory,
  ContextSnapshot,
  CostSummary,
} from '../../../domain/code/interfaces/index.js';
import type { SymbolHierarchy, UsageTraceResult } from '../../../domain/code/interfaces/symbol-relations.js';
import type { FindSymbolOptions, FindSymbolsOptions } from '../../../domain/code/interfaces/symbol-lookup.js';
import type { EmbeddingCoverage } from '../../../domain/code/interfaces/embedding-coverage.js';

export interface FileCatalog {
  getFile(projectId: number, path: string): DBFile | undefined;
  listFiles(projectId: number, language?: string): DBFile[];
  getSymbolsByFile(projectId: number, filePath: string): DBSymbol[];
  getDependencies(fileId: number, projectId?: number): DBFileDependency[];
  getDependents(projectId: number, fileId: number): DBFileDependent[];
}

export interface SymbolCatalog {
  getProjectByName(name: string): Project | undefined;
  getProject(id: number): Project | undefined;
  getSymbolById(id: number, projectId?: number): DBSymbol | undefined;
  getSymbolCallers(projectId: number, symbolName: string): DBSymbolReference[];
  getSymbolRelations(symbolId: number, projectId?: number): DBSymbolRelation[];
  getClassMembers(parentName: string, projectId: number): DBSymbol[];
  getSymbolHierarchy(projectId: number, symbolName: string): SymbolHierarchy;
  getImplementors(projectId: number, interfaceName: string): DBSymbol[];
  findSymbolByName(projectId: number, name: string, opts?: FindSymbolOptions): DBSymbol | undefined;
  findSymbolsByName(projectId: number, name: string, opts?: FindSymbolsOptions): DBSymbol[];
  traceSymbolUsage(projectId: number, symbolName: string, maxDepth?: number): UsageTraceResult;
}

export interface ProjectCatalog {
  listProjects(): Project[];
  getStats(projectId: number, opts?: { fresh?: boolean }): ProjectStats;
  listConcepts(projectId: number): Array<{ concept: string; count: number }>;
  listSnapshots(projectId: number, category?: SnapshotCategory): ContextSnapshot[];
  getCostSummary(projectId: number, since?: string): CostSummary;
  getEmbeddingCoverage(projectId: number): EmbeddingCoverage;
  getCircularDeps(projectId: number): Array<{ path_a: string; path_b: string }>;
  getTopHubs(projectId: number, limit: number): Array<{ path: string; dependents: number }>;
}
