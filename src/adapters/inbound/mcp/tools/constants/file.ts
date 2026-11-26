import { type McpTool } from '../../tool.js';
import { get_dependencies, get_dependents, get_recently_modified_files } from '../files/dependencies.js';
import { list_directory } from '../files/directory.js';
import { read_file } from '../files/read.js';
import { get_file_skeleton, get_file_structure } from '../files/structure.js';

export const fileTools: McpTool[] = [
  get_file_structure,
  get_file_skeleton,
  read_file,
  list_directory,
  get_recently_modified_files,
  get_dependencies,
  get_dependents,
];
