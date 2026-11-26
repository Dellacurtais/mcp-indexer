import type { Project } from '../../../../../domain/code/interfaces/index.js';

export type ProjectUpdates = Partial<
  Pick<
    Project,
    | 'name'
    | 'description'
    | 'group_name'
    | 'root_path'
    | 'provider'
    | 'model'
    | 'last_indexed'
    | 'structural_indexed_at'
    | 'file_count'
    | 'symbol_count'
    | 'embeddings_enabled'
    | 'search_mode'
    | 'node_version'
    | 'runner_shell'
    | 'builder_json'
    | 'language_levels'
    | 'runtime_versions'
    | 'package_managers'
    | 'git_remote'
    | 'default_branch'
  >
>;
