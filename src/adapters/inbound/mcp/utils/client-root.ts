import type { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { fileURLToPath } from 'node:url';

/** Ask the client for its workspace roots; return the first as a path, or null. */
export async function rootFromClientRoots(server: Server): Promise<string | null> {
  try {
    const res = await server.listRoots();
    const uri = res.roots?.[0]?.uri;
    if (!uri) return null;
    return uri.startsWith('file:') ? fileURLToPath(uri) : uri;
  } catch {
    return null; // client doesn't expose roots
  }
}
