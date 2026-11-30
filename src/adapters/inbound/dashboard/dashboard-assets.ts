import { readFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
import { BROWSER_DIR, BROWSER_PATH, MODULE_PATH, MIME, PUBLIC_DIR, PUBLIC_PATH } from './constants/server.js';

export class DashboardAssets {
  async respond(path: string): Promise<Response> {
    if (path.startsWith(BROWSER_PATH)) {
      const name = path.slice(BROWSER_PATH.length);
      if (MODULE_PATH.test(name)) return this.read(BROWSER_DIR, name);
      return new Response(null, { status: 404 });
    }
    if (path.startsWith('/api/') || path === '/api') return new Response(null, { status: 404 });
    const name = path.slice(1);
    if (!extname(name)) return this.read(PUBLIC_DIR, 'index.html');
    if (PUBLIC_PATH.test(name) && MIME[extname(name)]) return this.read(PUBLIC_DIR, name);
    return new Response(null, { status: 404 });
  }

  private async read(directory: string, name: string): Promise<Response> {
    try {
      const body = await readFile(join(directory, name));
      return new Response(new Uint8Array(body), { headers: { 'Content-Type': MIME[extname(name)] } });
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code;
      if (code === 'ENOENT' || code === 'ENOTDIR' || code === 'EISDIR')
        return new Response(null, { status: 404 });
      throw error;
    }
  }
}
