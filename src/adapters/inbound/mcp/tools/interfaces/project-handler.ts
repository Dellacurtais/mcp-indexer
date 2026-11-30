import type { Project } from '../../../../../domain/code/interfaces/index.js';
import type { ToolContext } from '../../interfaces/context.js';
import type { AuthContext } from '../../tool.js';

export type ProjectToolHandler = (
  args: Record<string, unknown>,
  ctx: ToolContext,
  project: Project,
  authCtx?: AuthContext,
) => Promise<string> | string;
