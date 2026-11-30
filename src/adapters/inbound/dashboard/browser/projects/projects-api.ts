import type { DashboardClient } from '../http/dashboard-client.js';
import type { ProfileStatus } from '../../routes/interfaces/profile.js';
import { PROJECTS_API } from './constants/projects.js';
import type { ProjectSummary, ProjectStatus } from '../../routes/interfaces/projects.js';

export class ProjectsApi {
  constructor(private readonly http: DashboardClient) {}

  async list(): Promise<ProjectSummary[]> {
    const result = await this.http.get<{ projects: ProjectSummary[] }>(PROJECTS_API);
    return result.projects;
  }

  register(rootPath: string): Promise<unknown> {
    return this.http.post(PROJECTS_API, { rootPath });
  }

  status(id: number): Promise<ProjectStatus> {
    return this.http.get(PROJECTS_API + '/' + id + '/status');
  }

  profile(id: number): Promise<ProfileStatus> {
    return this.http.get(PROJECTS_API + '/' + id + '/profile');
  }

  configureProfile(id: number, values: Record<string, unknown>): Promise<unknown> {
    return this.http.post(PROJECTS_API + '/' + id + '/profile', values);
  }

  startIndex(id: number): Promise<{ runId: string }> {
    return this.http.post(PROJECTS_API + '/' + id + '/index', {});
  }

  progress(id: number, runId: string): EventSource {
    return new EventSource(PROJECTS_API + '/' + id + '/index/stream?' + new URLSearchParams({ runId }));
  }
}
