import { servedProject } from '../../domain/projects/utils/served-project.js';
import { explorerOptions } from '../../adapters/outbound/config/utils/explorer-options.js';
import type { OpenMcpProject } from '../../adapters/inbound/mcp/interfaces/project-session.js';
import type { ToolContext } from '../../adapters/inbound/mcp/interfaces/context.js';
import { SqliteExplorationJournal } from '../../adapters/outbound/sqlite/exploration-journal.js';
import { ExploreProject } from '../../application/explorer/explore-project.js';
import { DEFAULT_POLL_MS } from '../../application/explorer/constants/jobs.js';
import { TerminalSessions } from '../../adapters/outbound/terminal/terminal-sessions.js';
import { resolveExplorerTarget } from '../../adapters/outbound/config/explorer-target.js';
import { createChatProvider } from '../chat-provider.js';
import { closeIndexWorkspace } from '../indexing/workspace-index.js';
import { openProject, resolveRoot, startIncrementalWatch, log } from '../workspace.js';
import { codeServices } from './code-services.js';
import { reindexService } from './reindex.js';

export const openMcpProject: OpenMcpProject = (input, options, explorerTools) => {
  const root = resolveRoot(input),
    opened = openProject(root, options);
  const { db, project, providerStore, runtime } = opened;
  try {
    const terminal = new TerminalSessions();
    const pollMs = Number.parseInt(process.env.MCP_EXPLORE_POLL_MS ?? '', 10);
    const exploration = new ExploreProject(
      () => {
        const target = resolveExplorerTarget();
        if (!target) return { unavailable: 'unconfigured' };
        if (target.kind === 'copilot' && !providerStore.getOAuth('copilot'))
          return { unavailable: 'disconnected' };
        return { provider: createChatProvider(providerStore, target) };
      },
      () => explorerTools(tools),
      new SqliteExplorationJournal(db),
      pollMs > 0 ? pollMs : DEFAULT_POLL_MS,
      log,
      explorerOptions(process.env),
    );
    const tools: ToolContext = {
      ...codeServices(opened),
      projectId: project.id,
      project: (name) => servedProject(db.getProject(project.id), name),
      reindex: reindexService(opened),
      terminal,
      exploration,
    };
    const fileCount = db.getStats(project.id).file_count;
    const watcher = options.watch !== false ? startIncrementalWatch(opened, root) : undefined;
    const warm = opened.embeddingsOn
      ? runtime.search
          .search(project.id, project.name, 'warm up the index', { mode: 'vector', type: 'all', limit: 1 })
          .then(
            () => log('search models warmed'),
            () => {},
          )
      : undefined;
    let closing: Promise<void> | undefined;
    async function close() {
      try {
        terminal.disposeAllSessions();
        await watcher?.stopAll();
        await Promise.all([warm, exploration.close()]);
      } finally {
        await closeIndexWorkspace(opened);
      }
    }
    return { name: project.name, root, fileCount, tools, close: () => (closing ??= close()) };
  } catch (error) {
    void opened.close().catch((closeError) => log(String(closeError)));
    throw error;
  }
};
