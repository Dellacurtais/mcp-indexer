import type { WithProjectProfile } from '../ports/interfaces/project-profile.js';

export class ConfigureProjectProfile {
  constructor(private readonly withWorkspace: WithProjectProfile) {}

  execute(path: string, name: string, options: Record<string, unknown>) {
    return this.withWorkspace((workspace) =>
      workspace.transaction(() => {
        const { project } = workspace.projects.register(path);
        return workspace.configure(`code:${project.id}`, name, options);
      }),
    );
  }
}
