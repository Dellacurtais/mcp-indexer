import type {
  DBFile,
  DBFileDependency,
  DBFileDependent,
  Project,
} from '../../../domain/code/interfaces/index.js';

export interface FileDependenciesActions {
  recent(project: Project, limit?: number): DBFile[];
  imports(project: Project, path: string): DBFileDependency[];
  dependents(project: Project, path: string): DBFileDependent[];
}
