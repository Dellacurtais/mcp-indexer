import { defineTool } from '../../tool.js';
import {
  GET_RECENTLY_MODIFIED_FILES_TOOL,
  GET_DEPENDENCIES_TOOL,
  GET_DEPENDENTS_TOOL,
} from './constants/dependencies-tools.js';
import { withProject } from '../utils/project-tool.js';

export const get_recently_modified_files = defineTool({
  ...GET_RECENTLY_MODIFIED_FILES_TOOL,
  handler: withProject((args, { dependencies }, project) => {
    const files = dependencies.recent(project, args.limit as number | undefined);
    return files.map((f) => `${f.updated_at} ${f.path} (${f.line_count}L)`).join('\n') || 'No files.';
  }),
});
export const get_dependencies = defineTool({
  ...GET_DEPENDENCIES_TOOL,
  handler: withProject((args, { dependencies }, project) => {
    const deps = dependencies.imports(project, args.file_path as string);
    return (
      deps
        .map((d) => `${d.dep_type} ${d.import_path}${d.target_file_path ? ' → ' + d.target_file_path : ''}`)
        .join('\n') || 'No dependencies found.'
    );
  }),
});
export const get_dependents = defineTool({
  ...GET_DEPENDENTS_TOOL,
  handler: withProject((args, { dependencies }, project) => {
    const deps = dependencies.dependents(project, args.file_path as string);
    return deps.map((d) => `${d.source_file_path} (${d.import_path})`).join('\n') || 'No dependents found.';
  }),
});
