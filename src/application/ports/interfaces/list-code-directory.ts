import type { Project } from '../../../domain/code/interfaces/index.js';
export interface ListDirectoryOptions {
  path?: string;
  depth?: number;
}
export interface ListCodeDirectoryActions {
  list(project: Project, input: ListDirectoryOptions): string;
}
