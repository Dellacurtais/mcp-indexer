import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { CallToolRequestSchema, ListToolsRequestSchema } from '@modelcontextprotocol/sdk/types.js';
import { rootFromClientRoots } from './utils/client-root.js';
import { serverIdentity } from './utils/server-identity.js';
import type { McpProjectSession, OpenMcpProject, ServeOptions } from './interfaces/project-session.js';
import { log } from '../utils/stderr.js';
import { scrubError } from './utils/scrub-error.js';
import { toToolSpec } from './explorer/tool-schema.js';
import { SERVER_INSTRUCTIONS } from './instructions.js';
import type { ToolContext } from './interfaces/context.js';
import { resolveAllowlist, shapeRegistry } from './shaping.js';
import type { McpTool } from './tool.js';
import { buildToolRegistry } from './tools/index.js';

export async function serveProject(
  open: OpenMcpProject,
  rootArg: string | undefined,
  opts: ServeOptions,
): Promise<void> {
  const base = buildToolRegistry();
  const allowed = new Set(resolveAllowlist());
  // Static tool defs (allowlisted) — returned for ListTools without needing the
  // project resolved yet, so the handshake/tool-list never blocks.
  const staticDefs = [...base.values()]
    .filter((t) => allowed.has(t.name))
    .map((t) => ({ name: t.name, description: t.description, inputSchema: t.inputSchema }));

  const server = new Server(serverIdentity(), {
    capabilities: { tools: {} },
    instructions: SERVER_INSTRUCTIONS,
  });

  let opened: McpProjectSession | null = null;
  let closing = false;
  let readyP: Promise<{ registry: Map<string, McpTool>; ctx: ToolContext }> | null = null;

  const resolveAndOpen = async (): Promise<{ registry: Map<string, McpTool>; ctx: ToolContext }> => {
    const rawRoot = rootArg && rootArg.trim().length > 0 ? rootArg : await rootFromClientRoots(server);
    if (!rawRoot) {
      throw new Error(
        'no workspace detected. Pass an explicit path in the MCP config ' +
          '(…/dist/cli/index.js serve <project-root>) — your editor did not provide a workspace root.',
      );
    }
    if (closing) throw Error('Server is closing');
    opened = open(
      rawRoot,
      opts,
      (ctx) =>
        new Map(
          [...base].map(([name, tool]) => [
            name,
            { spec: toToolSpec(tool), execute: (args) => tool.handler(args, ctx) },
          ]),
        ),
    );
    const registry = shapeRegistry(base, { projectName: opened.name });
    const { fileCount, root } = opened;
    log(
      `serving ${opened.name} (${root}) — ${registry.size} tools, ${fileCount} files indexed` +
        (fileCount === 0 ? ` — ask me to "reindex" (or run: code-context index ${root})` : ''),
    );
    return { registry, ctx: opened.tools };
  };
  const ready = (): Promise<{ registry: Map<string, McpTool>; ctx: ToolContext }> => {
    if (!readyP) {
      readyP = resolveAndOpen().catch((e) => {
        readyP = null; // allow retry on the next call
        throw e;
      });
    }
    return readyP;
  };

  server.setRequestHandler(ListToolsRequestSchema, async () => ({ tools: staticDefs }));

  server.setRequestHandler(CallToolRequestSchema, async (req) => {
    let r: { registry: Map<string, McpTool>; ctx: ToolContext };
    try {
      r = await ready();
    } catch (e) {
      return { content: [{ type: 'text', text: e instanceof Error ? e.message : String(e) }], isError: true };
    }
    const tool = r.registry.get(req.params.name);
    if (!tool) {
      return { content: [{ type: 'text', text: `unknown tool: ${req.params.name}` }], isError: true };
    }
    try {
      if (closing) throw Error('Server is closing');
      const work = Promise.resolve(
        tool.handler((req.params.arguments ?? {}) as Record<string, unknown>, r.ctx),
      );
      active.add(work);
      let out;
      try {
        out = await work;
      } finally {
        active.delete(work);
      }
      return { content: [{ type: 'text', text: typeof out === 'string' ? out : String(out) }] };
    } catch (e) {
      const detail = e instanceof Error ? e.message : String(e);
      log(`tool "${req.params.name}" error: ${detail}`);
      return { content: [{ type: 'text', text: scrubError(detail) }], isError: true };
    }
  });

  let done: Promise<void> | undefined;
  const active = new Set<Promise<unknown>>();
  const close = () => {
    closing = true;
    return (done ??= (async () => {
      try {
        await Promise.allSettled([...active]);
        await opened?.close();
      } finally {
        process.removeListener('SIGINT', shutdown);
        process.removeListener('SIGTERM', shutdown);
      }
    })());
  };
  const shutdown = () => {
    void server.close().finally(close);
  };
  process.once('SIGINT', shutdown);
  process.once('SIGTERM', shutdown);
  server.onclose = () => {
    void close();
  };
  try {
    await server.connect(new StdioServerTransport());
  } catch (error) {
    await close();
    throw error;
  }
  void ready().catch(() => {});
}
