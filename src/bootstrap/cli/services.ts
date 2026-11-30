import type { CliServices } from '../../adapters/inbound/cli/interfaces/services.js';
import { startDashboardServer } from '../../adapters/inbound/dashboard/server.js';
import { LocalProjectScaffold } from '../../adapters/outbound/filesystem/project-scaffold.js';
import { packageVersion } from '../../adapters/outbound/filesystem/utils/package-version.js';
import { openBrowser } from '../../adapters/outbound/filesystem/utils/open-browser.js';
import { SearchProject } from '../../application/code/search-project.js';
import { CODE_SEARCH_MAX_LIMIT } from '../../application/code/constants/search.js';
import { InstallProject } from '../../application/projects/install-project.js';
import { collectionWorkspace, createCollectionServices } from '../documentation.js';
import { ConfigureProjectProfile } from '../../application/code/configure-project-profile.js';
import { ProbeModelProfile } from '../../application/retrieval/probe-model-profile.js';
import { ProfileModels } from '../../adapters/outbound/models/profile-models.js';
import { ProfileModelCache } from '../../adapters/outbound/models/profile-model-cache.js';
import { createWorkspaceIndex } from '../indexing/workspace-index.js';
import { openCollection } from '../mcp/collection-session.js';
import { openMcpProject } from '../mcp/project-session.js';
import { createProjectServices } from '../project-services.js';
import { createCopilotServices } from '../provider-services.js';
import { packageRoot } from '../utils/package-root.js';
import { withProjectSearch } from '../utils/with-project-search.js';
import { resolveRoot } from '../workspace.js';
import { createEnrichment } from './enrichment.js';
export function createCliServices(): CliServices {
  const { repository, directories, projects } = createProjectServices();
  const index = createWorkspaceIndex(),
    root = packageRoot(import.meta.url);
  const profiles = new ConfigureProjectProfile(collectionWorkspace());
  return {
    root: resolveRoot,
    projects,
    index,
    search: new SearchProject(repository, directories, withProjectSearch, CODE_SEARCH_MAX_LIMIT),
    collections: createCollectionServices(),
    async probeModels(name, opts) {
      const cache = new ProfileModelCache();
      try {
        return await new ProbeModelProfile(new ProfileModels(cache)).execute(name, opts);
      } finally {
        await cache.dispose();
      }
    },
    configureProject: (path, name, opts) => profiles.execute(path, name, opts),
    install: new InstallProject(directories, new LocalProjectScaffold(root), index),
    enrich: createEnrichment(),
    login: createCopilotServices().login,
    openProject: openMcpProject,
    openCollection,
    version: (entry) => packageVersion(root, entry),
    async dashboard(options) {
      const server = await startDashboardServer({
        port: options.port ?? Number(process.env.MCP_INDEX_PORT ?? '7333'),
      });
      if (options.open !== false) openBrowser(server.url);
      return server;
    },
  };
}
