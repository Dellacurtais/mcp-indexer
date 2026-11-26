import type { ExplorerTool } from '../../../../application/ports/interfaces/exploration.js';
import type { ToolContext } from './context.js';
export interface ServeOptions {
  watch?: boolean;
  noEmbeddings?: boolean;
}
export interface McpProjectSession {
  name: string;
  root: string;
  fileCount: number;
  tools: ToolContext;
  close(): Promise<void>;
}
export type OpenMcpProject = (
  input: string,
  options: ServeOptions,
  explorerTools: (ctx: ToolContext) => ReadonlyMap<string, ExplorerTool>,
) => McpProjectSession;
