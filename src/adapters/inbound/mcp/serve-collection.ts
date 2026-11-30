import { serverIdentity } from './utils/server-identity.js';
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { CallToolRequestSchema, ListToolsRequestSchema } from '@modelcontextprotocol/sdk/types.js';
import type { DocumentSession } from '../../../application/ports/interfaces/document-reader.js';
import { callDocumentTool, docDefinitions } from './document-tools.js';

export async function serveCollection(name: string, open: (name: string) => DocumentSession) {
  const session = open(name);
  const server = new Server(serverIdentity(), {
    capabilities: { tools: {} },
    instructions: 'Search documentation, navigate its outline and cite passage IDs.',
  });
  const active = new Set<Promise<unknown>>();
  server.setRequestHandler(ListToolsRequestSchema, async () => ({ tools: docDefinitions }));
  server.setRequestHandler(CallToolRequestSchema, async ({ params }) => {
    try {
      const work = callDocumentTool(session.query, { collection: name }, params.name, params.arguments ?? {});
      active.add(work);
      let value;
      try {
        value = await work;
      } finally {
        active.delete(work);
      }
      return { content: [{ type: 'text', text: JSON.stringify(value) }] };
    } catch (e) {
      return { isError: true, content: [{ type: 'text', text: e instanceof Error ? e.message : String(e) }] };
    }
  });
  server.onclose = () => {
    void Promise.allSettled(active).then(() => session.close());
  };
  try {
    await server.connect(new StdioServerTransport());
  } catch (error) {
    await session.close();
    throw error;
  }
}
