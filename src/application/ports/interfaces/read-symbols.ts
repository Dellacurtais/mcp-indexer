import type { Project } from '../../../domain/code/interfaces/index.js';
export interface SymbolBodyOptions {
  symbolName: string;
  filePath?: string;
  format?: string;
}
export interface SymbolNeighborsOptions {
  projectName?: string;
  symbolId: number;
  limit?: number;
}
export interface ReadSymbolsActions {
  body(project: Project, input: SymbolBodyOptions): string;
  neighbors(input: SymbolNeighborsOptions): Promise<string>;
}
