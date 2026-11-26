import type { McpTool } from '../../tool.js';
import { resolveProject } from '../../utils/tool-arguments.js';
import type { ProjectToolHandler } from '../interfaces/project-handler.js';

/**
 * Wrap a handler so it receives the resolved project. Throws the same
 * "Project not found" error that `resolveProject` does, keeping user-facing
 * messages unchanged.
 */
export function withProject(handler: ProjectToolHandler): McpTool['handler'] {
  return (args, ctx, authCtx) => {
    const project = resolveProject(ctx.db, args.project_name as string, ctx.projectId);
    return handler(args, ctx, project, authCtx);
  };
}

/**
 * Normalize a file path from AI input to the forward-slash relative form stored
 * in the database. Handles backslashes (Windows), leading `./`, and absolute
 * paths that include the project root prefix.
 */
export function normalizeFilePath(filePath: string, projectRoot?: string): string {
  if (typeof filePath !== 'string' || filePath.trim() === '') {
    // Clear, actionable error instead of a raw TypeError when a required
    // `file_path` is missing/non-string (the MCP layer doesn't enforce required).
    throw new Error("'file_path' is required — pass a string path relative to the project root.");
  }
  let p = filePath.replace(/\\/g, '/');
  if (p.startsWith('./')) p = p.slice(2);
  if (projectRoot) {
    const root = projectRoot.replace(/\\/g, '/').replace(/\/$/, '') + '/';
    if (p.startsWith(root)) p = p.slice(root.length);
  }
  return p;
}

/**
 * Render a tool result in either JSON or human-readable text form. Replaces
 * the scattered `const asJson = args.format === 'json'; if (asJson) { ... }`
 * branching that existed in 7+ tools.
 */
export function formatOutput<T>(
  args: Record<string, unknown>,
  data: T,
  renderText: (data: T) => string,
): string {
  return args.format === 'json' ? JSON.stringify(data) : renderText(data);
}
export type { ProjectToolHandler } from '../interfaces/project-handler.js';
