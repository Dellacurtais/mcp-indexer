import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { CallToolRequestSchema, ListToolsRequestSchema } from '@modelcontextprotocol/sdk/types.js';
import { RagRuntime } from '../../../bootstrap/rag.js';
import { openDb } from '../../../bootstrap/workspace.js';
import { disposeModels } from '../../outbound/models/profile-models.js';
import { callDocumentTool, docDefinitions } from './document-tools.js';

export async function serveCollection(name: string) {
  const { db } = openDb();
  const rag = new RagRuntime(db);
  rag.documents.require(name);
  const server = new Server(
    { name: process.env.MCP_SERVER_NAME ?? 'code-context', version: '0.1.0' },
    {
      capabilities: { tools: {} },
      instructions: 'Search documentation, navigate its outline and cite passage IDs.',
    },
  );
  server.setRequestHandler(ListToolsRequestSchema, async () => ({ tools: docDefinitions }));
  server.setRequestHandler(CallToolRequestSchema, async ({ params }) => {
    try {
      const value = await callDocumentTool(
        rag.query,
        { collection: name },
        params.name,
        params.arguments ?? {},
      );
      return { content: [{ type: 'text', text: JSON.stringify(value) }] };
    } catch (e) {
      return { isError: true, content: [{ type: 'text', text: e instanceof Error ? e.message : String(e) }] };
    }
  });
  server.onclose = () => {
    db.close();
    void disposeModels();
  };
  await server.connect(new StdioServerTransport());
}
