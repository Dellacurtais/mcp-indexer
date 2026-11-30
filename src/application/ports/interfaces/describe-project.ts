import type { Project } from '../../../domain/code/interfaces/index.js';
export interface ProjectOverviewOptions {
  compact?: boolean;
  maxFiles?: number;
  maxTokens?: number;
}
export interface ProjectMapOptions {
  maxTokens?: number;
}
export interface DescribeProjectActions {
  list(): string;
  stats(project: Project): string;
  overview(project: Project, input: ProjectOverviewOptions): string;
  pulse(project: Project): string;
  architecture(project: Project): string;
  map(project: Project, input: ProjectMapOptions): string;
}
