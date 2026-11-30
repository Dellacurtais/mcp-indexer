export function servedProject<T extends { name: string }>(project: T | undefined, name?: string): T {
  if (!project || (name && project.name !== name))
    throw Error(`Project "${name}" not found. Use list_projects to see available projects.`);
  return project;
}
