import type { Project } from '../../../../../domain/code/interfaces/index.js';
import type { ToolContext } from '../../interfaces/context.js';
import type { AuthContext } from '../../tool.js';

/**
 * Handler variant that receives the already-resolved `project` as its
 * fourth argument, removing the boilerplate
 * `const project = resolveProject(db, args.project_name as string)`
 * that previously appeared in 27+ tool handlers.
 */
export type ProjectToolHandler = (
  args: Record<string, unknown>,
  ctx: ToolContext,
  project: Project,
  authCtx?: AuthContext,
) => Promise<string> | string;
