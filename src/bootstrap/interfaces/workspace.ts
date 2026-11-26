import type { ToolContext } from '../../adapters/inbound/mcp/interfaces/context.js';
import { CodeIndexDB } from '../../adapters/outbound/sqlite/db.js';

export interface OpenedProject {
  db: CodeIndexDB;
  project: { id: number; name: string };
  ctx: ToolContext;
  embeddingsOn: boolean;
}
