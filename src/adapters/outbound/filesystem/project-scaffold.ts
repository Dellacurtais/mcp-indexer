import { existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import type { InstallOpts, ProjectScaffold } from '../../../application/ports/interfaces/installation.js';
import { ensurePlanAgentTools, loadTemplate, writeIfAbsent } from './utils/editor-settings.js';
export class LocalProjectScaffold implements ProjectScaffold {
  constructor(private readonly packageDirectory: string) {}
  write(root: string, opts: InstallOpts, log: (message: string) => void) {
    const instructions = loadTemplate(join(this.packageDirectory, 'templates', 'copilot-instructions.md'));
    const serveEntry = join(this.packageDirectory, 'dist', 'cli', 'index.js').replace(/\\/g, '/');

    // .github/copilot-instructions.md — the canonical Copilot repo instructions.
    const githubDir = join(root, '.github');
    if (!existsSync(githubDir)) {
      mkdirSync(githubDir, { recursive: true });
      log('created .github/');
    }
    writeIfAbsent(
      join(githubDir, 'copilot-instructions.md'),
      instructions,
      !!opts.force,
      '.github/copilot-instructions.md',
      log,
    );

    // AGENTS.md — cross-agent standard (Copilot coding agent, Cursor, etc.).
    if (opts.agents) {
      writeIfAbsent(join(root, 'AGENTS.md'), instructions, !!opts.force, 'AGENTS.md', log);
    }

    // .vscode/mcp.json — wire the MCP server for VS Code (this build's dist path).
    if (opts.mcp) {
      const mcpJson =
        JSON.stringify(
          {
            servers: {
              'code-context': {
                command: 'node',
                args: [serveEntry, 'serve'],
                env: { MCP_SERVER_NAME: 'code-context', MCP_OUTPUT_CAP_LEVEL: 'economic' },
              },
            },
          },
          null,
          2,
        ) + '\n';
      const vscodeDir = join(root, '.vscode');
      if (!existsSync(vscodeDir)) mkdirSync(vscodeDir, { recursive: true });
      writeIfAbsent(join(vscodeDir, 'mcp.json'), mcpJson, !!opts.force, '.vscode/mcp.json', log);
      // Also expose the tools to VS Code's (experimental) Plan agent so /plan
      // researches with code-context, not just agent mode.
      ensurePlanAgentTools(root, log);
    }

    return serveEntry;
  }
}
