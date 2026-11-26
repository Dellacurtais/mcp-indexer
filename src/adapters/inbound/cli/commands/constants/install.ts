import { join } from 'node:path';
import { packageRoot } from '../../../../../bootstrap/utils/package-root.js';

// dist/cli/commands/install.js (or src/cli/commands/install.ts under tsx) →
// package root is three levels up (commands → cli → dist → root).
export const PKG_ROOT = packageRoot(import.meta.url);

export const TEMPLATE_PATH = join(PKG_ROOT, 'templates', 'copilot-instructions.md');

/** Embedded copy used if templates/ wasn't shipped (defensive — it normally is). */
export const FALLBACK_INSTRUCTIONS = `# Copilot instructions — use the \`code-context\` retrieval server

This repository is indexed by **code-context**, a local MCP server that provides
dense, read-only retrieval over the codebase (hybrid lexical + semantic search, a
tree-sitter symbol graph, and compact file/architecture digests). Prefer its
tools to ground every answer and edit in the real code — do **not** guess at APIs,
file locations, or call sites.

## How to use it (recommended flow)

1. **Orient** — call \`pack_context\` with the task in plain language (or
   \`get_project_pulse\` / \`get_architecture\` for an overview).
2. **Search** — \`search\` (mode \`auto\`), \`grep_code\` for exact strings,
   \`search_by_kind\` to list symbols of a kind.
3. **Drill** — \`get_file_skeleton\` / \`read_file\` / \`find_references\` /
   \`get_symbol_body\` / \`get_dependencies\` to navigate.

## Notes

- \`project_name\` is injected automatically — omit it.
- The server is **read-only**: keep your own edit/run/test loop.
- Prefer these tools over reading whole files — outputs are token-capped and dense.
`;

/**
 * VS Code's plan agent reads its extra tools from
 * `github.copilot.chat.planAgent.additionalTools` (experimental). MCP tools are
 * referenced as `<server-key>/<tool>` — or `<server-key>/*` for all of a
 * server's tools. The server key here is the `.vscode/mcp.json` key below.
 */
export const PLAN_AGENT_SETTING = 'github.copilot.chat.planAgent.additionalTools';

export const PLAN_AGENT_TOOL_REF = 'code-context/*';
