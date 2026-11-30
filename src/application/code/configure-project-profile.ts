import type { ProjectProfileActions, WithProjectProfile } from '../ports/interfaces/project-profile.js';

export class ConfigureProjectProfile implements ProjectProfileActions {
  constructor(private readonly withWorkspace: WithProjectProfile) {}

  read(id: number) {
    return this.withWorkspace(({ projects, generations }) => {
      if (!projects.status(id)) return undefined;
      const scope = `code:${id}` as const;
      return { profile: generations.profile(scope), active: generations.active(scope) };
    });
  }

  configure(id: number, name: string, options: Record<string, unknown>) {
    return this.withWorkspace((workspace) =>
      workspace.transaction(() =>
        workspace.projects.status(id) ? workspace.configure(`code:${id}`, name, options) : undefined,
      ),
    );
  }

  execute(path: string, name: string, options: Record<string, unknown>) {
    return this.withWorkspace((workspace) =>
      workspace.transaction(() => {
        const { project } = workspace.projects.register(path);
        return workspace.configure(`code:${project.id}`, name, options);
      }),
    );
  }
}
