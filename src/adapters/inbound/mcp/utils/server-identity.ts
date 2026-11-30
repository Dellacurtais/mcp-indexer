import { DEFAULT_SERVER_NAME, MCP_SERVER_VERSION } from '../constants/server.js';

export function serverIdentity() {
  return { name: process.env.MCP_SERVER_NAME ?? DEFAULT_SERVER_NAME, version: MCP_SERVER_VERSION };
}
