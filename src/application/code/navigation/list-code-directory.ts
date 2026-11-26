import type { FileCatalog } from '../../ports/interfaces/code-navigation.js';
import type { Project } from '../../../domain/code/interfaces/index.js';
import type {
  ListCodeDirectoryActions,
  ListDirectoryOptions,
} from '../../ports/interfaces/list-code-directory.js';
import type { CodeSource } from '../../ports/interfaces/code-source.js';
export class ListCodeDirectory implements ListCodeDirectoryActions {
  constructor(
    private readonly catalog: FileCatalog,
    private readonly files: CodeSource,
  ) {}
  list(project: Project, input: ListDirectoryOptions) {
    const prefix = input.path ?? '';
    const depth = input.depth ?? 2;
    const files = this.catalog.listFiles(project.id);
    const baseDepth = prefix ? prefix.split('/').filter(Boolean).length : 0;
    const filtered = files.filter((f) => !prefix || f.path.startsWith(prefix));
    const out: string[] = [];
    for (const f of filtered) {
      const parts = f.path.split('/');
      if (parts.length - baseDepth > depth + 1) continue;
      out.push(`${f.path} (${f.line_count}L)`);
    }
    if (out.length > 0) {
      return out.slice(0, 200).join('\n');
    }
    // Disk fallback: index is empty for this prefix. Walk the directory
    // directly so the agent gets useful results in non-indexed projects
    // and on freshly created paths.
    const diskEntries = this.files.listDirectoryFromDisk(project.root_path, prefix, depth);
    if (diskEntries.length === 0) {
      return 'Empty.';
    }
    return `[disk fallback — index has no entries for this path]\n` + diskEntries.slice(0, 200).join('\n');
  }
}
