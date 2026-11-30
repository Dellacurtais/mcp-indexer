import type { Project } from '../../../domain/code/interfaces/index.js';
export interface SymbolDetailsInput {
  projectName?: string;
  symbolId: number;
}
export interface ClassMembersInput {
  className: string;
}
export interface SymbolHierarchyInput {
  symbolName: string;
}
export interface ImplementationsInput {
  interfaceName: string;
}
export interface NavigateSymbolsActions {
  details(input: SymbolDetailsInput): string;
  members(project: Project, input: ClassMembersInput): string;
  hierarchy(project: Project, input: SymbolHierarchyInput): string;
  implementations(project: Project, input: ImplementationsInput): string;
}
