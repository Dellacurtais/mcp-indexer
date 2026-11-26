import type { McpTool } from '../../tool.js';
import type { ProjectToolHandler } from '../interfaces/project-handler.js';

export function withProject(handler: ProjectToolHandler): McpTool['handler'] {
  return (args, ctx, authCtx) => {
    const project = ctx.project(args.project_name as string);
    return handler(args, ctx, project, authCtx);
  };
}
