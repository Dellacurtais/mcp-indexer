import type { Project } from '../../../domain/code/interfaces/index.js';
export interface ReadFileOptions {
  filePath: string;
  symbol?: string;
  aroundLine?: number;
  startLine?: number;
  endLine?: number;
  maxLines?: number;
  force?: boolean;
  searchTerm?: string;
}
export interface ReadCodeFileActions {
  read(project: Project, input: ReadFileOptions): string;
}
