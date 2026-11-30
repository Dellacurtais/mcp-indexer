import type { InstallActions, InstallOpts } from '../../../../application/ports/interfaces/installation.js';
import {
  PLAN_AGENT_SETTING,
  PLAN_AGENT_TOOL_REF,
} from '../../../../domain/projects/constants/editor-settings.js';
import { indexOutput } from './utils/index-output.js';
import { log } from '../../utils/stderr.js';
export async function runInstall(installation: InstallActions, input: string, opts: InstallOpts) {
  const { root, serveEntry } = await installation.execute(input, opts, log, indexOutput());
  log('');
  log('Next steps:');
  if (!opts.index) log(`  • Index the repo:   code-context index "${root}"`);
  if (!opts.mcp) {
    log('  • Configure the MCP server in your editor:');
    log('       VS Code   → re-run with --mcp, or add .vscode/mcp.json');
    log(`       JetBrains → ~/.config/github-copilot/intellij/mcp.json → "args": ["${serveEntry}", "serve"]`);
  } else {
    log(
      `  • JetBrains too? add to ~/.config/github-copilot/intellij/mcp.json → "args": ["${serveEntry}", "serve"]`,
    );
    log(
      `  • Plan agent: ${PLAN_AGENT_SETTING} now includes "${PLAN_AGENT_TOOL_REF}" (.vscode/settings.json).`,
    );
  }
  log('  • Open Copilot Chat in AGENT mode (the tools are hidden in Ask/Edit).');
}
