import type { Project } from '../../../domain/code/interfaces/index.js';
export interface FindReferencesOptions {
  symbolName: string;
  filePath?: string;
  format?: string;
}
export interface TraceUsageOptions {
  depth?: number;
  symbolName: string;
}
export interface FindReferencesActions {
  find(project: Project, input: FindReferencesOptions): Promise<string>;
  trace(project: Project, input: TraceUsageOptions): Promise<string>;
}
