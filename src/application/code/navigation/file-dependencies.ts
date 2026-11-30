import type { FileCatalog } from '../../ports/interfaces/code-navigation.js';
import type { Project } from '../../../domain/code/interfaces/index.js';
import type { FileDependenciesActions } from '../../ports/interfaces/file-dependencies.js';
import { normalizeFilePath } from '../../../domain/code/utils/normalize-file-path.js';
import { DEFAULT_RECENT_FILES } from '../constants/read.js';

export class FileDependencies implements FileDependenciesActions {
  constructor(private readonly catalog: FileCatalog) {}

  recent(project: Project, limit = DEFAULT_RECENT_FILES) {
    return this.catalog
      .listFiles(project.id)
      .sort((a, b) => (b.updated_at || '').localeCompare(a.updated_at || ''))
      .slice(0, limit);
  }
  imports(project: Project, path: string) {
    return this.catalog.getDependencies(this.requireFile(project, path).id, project.id);
  }
  dependents(project: Project, path: string) {
    return this.catalog.getDependents(project.id, this.requireFile(project, path).id);
  }
  private requireFile(project: Project, path: string) {
    const filePath = normalizeFilePath(path, project.root_path);
    const file = this.catalog.getFile(project.id, filePath);
    if (!file)
      throw Error(
        `File "${filePath}" not found in index. Use list_directory or search to find the correct path. Do not retry with the same file_path.`,
      );
    return file;
  }
}
