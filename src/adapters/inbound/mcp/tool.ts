import type { McpTool } from './interfaces/tool.js';

/**
 * Identity helper for defining a tool with full type inference.
 * Drop a `defineTool({ ... })` object in any file under tools/ and
 * re-export it from tools/index.ts to plug a new tool into the server.
 */
export function defineTool(tool: McpTool): McpTool {
  return tool;
}
export type { AuthContext, McpTool, McpToolInputSchema } from './interfaces/tool.js';
