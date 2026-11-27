import type { CollectionActions } from '../../../../application/ports/interfaces/collections.js';
import type { CopilotDeviceFlow } from '../../../../application/ports/interfaces/copilot.js';
import type { EnrichActions } from '../../../../application/ports/interfaces/enrichment.js';
import type { InstallActions } from '../../../../application/ports/interfaces/installation.js';
import type { ProjectSearchActions } from '../../../../application/ports/interfaces/project-search.js';
import type { ProjectActions } from '../../../../application/ports/interfaces/projects.js';
import type { IndexWorkspaceActions } from '../../../../application/ports/interfaces/index-workspace.js';
import type { DocumentSession } from '../../../../application/ports/interfaces/document-reader.js';
import type { PackageVersion } from '../../../../application/ports/interfaces/build-info.js';
import type { SemanticProfile } from '../../../../domain/retrieval/profiles.js';
import type { ModelProbe } from '../../../../application/ports/interfaces/model-probe.js';
import type { OpenMcpProject } from '../../mcp/interfaces/project-session.js';
import type { UiOpts } from '../commands/interfaces/ui.js';
export interface CliServices {
  search: ProjectSearchActions;
  index: IndexWorkspaceActions;
  projects: ProjectActions;
  collections: CollectionActions;
  probeModels: ModelProbe['execute'];
  enrich: EnrichActions;
  install: InstallActions;
  login: CopilotDeviceFlow;
  openProject: OpenMcpProject;
  root(path: string): string;
  version(entry: string): PackageVersion;
  openCollection(name: string): DocumentSession;
  configureProject(path: string, name: string, opts: Record<string, unknown>): Promise<SemanticProfile>;
  dashboard(opts: UiOpts): Promise<{ close(): Promise<void> }>;
}
