import type { Scope, SemanticProfile } from '../../../domain/retrieval/profiles.js';
import type { ProfileStatus } from '../../../domain/retrieval/interfaces/profile-status.js';
import type { GenerationPort } from './semantic-index.js';
import type { ProjectActions } from './projects.js';

export interface ProjectProfileActions {
  read(id: number): Promise<ProfileStatus | undefined>;
  configure(
    id: number,
    profile: string,
    options: Record<string, unknown>,
  ): Promise<SemanticProfile | undefined>;
}

export interface ProjectProfileWorkspace {
  projects: Pick<ProjectActions, 'register' | 'status'>;
  generations: Pick<GenerationPort, 'profile' | 'active'>;
  transaction<T>(work: () => T): T;
  configure(scope: Scope, profile: string, options: Record<string, unknown>): SemanticProfile;
}
export type WithProjectProfile = <T>(operation: (workspace: ProjectProfileWorkspace) => T) => Promise<T>;
