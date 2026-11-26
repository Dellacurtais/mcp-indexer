import type { Project } from '../../../domain/code/interfaces/index.js';
export interface PrepareEditOptions {
  symbolName: string;
  filePath?: string;
  maxCallers?: number;
  format?: string;
}
export interface PrepareSymbolEditActions {
  prepare(project: Project, input: PrepareEditOptions): Promise<string>;
}
