import { defineTool } from '../../tool.js';
import { normalizeFilePath, withProject } from '../utils/project-tool.js';

export const get_recently_modified_files = defineTool({
  name: 'get_recently_modified_files',
  description: 'List recently indexed/modified files.',
  inputSchema: {
    type: 'object',
    properties: { project_name: { type: 'string' }, limit: { type: 'number' } },
    required: ['project_name'],
  },
  handler: withProject((args, { db }, project) => {
    const limit = (args.limit as number) ?? 20;
    const files = db
      .listFiles(project.id)
      .sort((a, b) => (b.updated_at || '').localeCompare(a.updated_at || ''))
      .slice(0, limit);
    return files.map((f) => `${f.updated_at} ${f.path} (${f.line_count}L)`).join('\n') || 'No files.';
  }),
});

export const get_dependencies = defineTool({
  name: 'get_dependencies',
  description: 'Get file dependencies (imports)',
  inputSchema: {
    type: 'object',
    properties: { project_name: { type: 'string' }, file_path: { type: 'string' } },
    required: ['project_name', 'file_path'],
  },
  handler: withProject((args, { db }, project) => {
    const filePath = normalizeFilePath(args.file_path as string, project.root_path);
    const file = db.getFile(project.id, filePath);
    if (!file)
      throw new Error(
        `File "${filePath}" not found in index. Use list_directory or search to find the correct path. Do not retry with the same file_path.`,
      );
    const deps = db.getDependencies(file.id, project.id);
    return (
      deps
        .map((d) => `${d.dep_type} ${d.import_path}${d.target_file_path ? ` → ${d.target_file_path}` : ''}`)
        .join('\n') || 'No dependencies found.'
    );
  }),
});

export const get_dependents = defineTool({
  name: 'get_dependents',
  description: 'Get files that depend on a given file',
  inputSchema: {
    type: 'object',
    properties: { project_name: { type: 'string' }, file_path: { type: 'string' } },
    required: ['project_name', 'file_path'],
  },
  handler: withProject((args, { db }, project) => {
    const filePath = normalizeFilePath(args.file_path as string, project.root_path);
    const file = db.getFile(project.id, filePath);
    if (!file)
      throw new Error(
        `File "${filePath}" not found in index. Use list_directory or search to find the correct path. Do not retry with the same file_path.`,
      );
    const deps = db.getDependents(project.id, file.id);
    return deps.map((d) => `${d.source_file_path} (${d.import_path})`).join('\n') || 'No dependents found.';
  }),
});
