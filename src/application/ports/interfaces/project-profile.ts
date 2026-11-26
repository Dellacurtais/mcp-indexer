import type { Scope, SemanticProfile } from '../../../domain/retrieval/profiles.js';
import type { ProjectActions } from './projects.js';

export interface ProjectProfileWorkspace {
  projects: Pick<ProjectActions, 'register'>;
  transaction<T>(work: () => T): T;
  configure(scope: Scope, profile: string, options: Record<string, unknown>): SemanticProfile;
}
export type WithProjectProfile = <T>(operation: (workspace: ProjectProfileWorkspace) => T) => Promise<T>;
