import type { Project } from '../../../domain/code/interfaces/index.js';
export interface DescribeFileOptions {
  filePath: string;
  maxSymbols?: number;
}
export interface FileSkeletonOptions {
  filePath: string;
  kind?: string;
  filter?: string;
  maxSymbols?: number;
}
export interface InspectFileStructureActions {
  describe(project: Project, input: DescribeFileOptions): Promise<string>;
  skeleton(project: Project, input: FileSkeletonOptions): Promise<string>;
}
