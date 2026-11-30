import type { ProjectIdentity } from '../../../../domain/projects/interfaces/catalog.js';

export function projectIdentity({ id, name, root_path }: ProjectIdentity): ProjectIdentity {
  return { id, name, root_path };
}
