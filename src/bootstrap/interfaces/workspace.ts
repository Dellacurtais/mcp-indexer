import type { ModelPort } from '../../application/ports/interfaces/semantic-index.js';
import type { ToolContext } from '../../adapters/inbound/mcp/interfaces/context.js';
import { CodeIndexDB } from '../../adapters/outbound/sqlite/db.js';

export interface ProjectOpenOptions {
  noEmbeddings?: boolean;
  models?: ModelPort;
}

export interface OpenedProject {
  db: CodeIndexDB;
  project: { id: number; name: string };
  ctx: ToolContext;
  embeddingsOn: boolean;
}
