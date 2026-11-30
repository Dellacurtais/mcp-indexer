import { CRAWLER_AGENT, FETCH_TIMEOUT_MS, MAX_RESPONSE_BYTES } from '../constants/web-source.js';

export async function fetchPage(url: URL, signal?: AbortSignal) {
  const timeout = AbortSignal.timeout(FETCH_TIMEOUT_MS);
  return fetch(url, {
    redirect: 'manual',
    headers: { 'user-agent': CRAWLER_AGENT },
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
  });
}

export async function limited(response: Response): Promise<Uint8Array> {
  const reader = response.body?.getReader();
  if (!reader) return new Uint8Array();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > MAX_RESPONSE_BYTES) {
        await reader.cancel();
        throw Error('Document exceeds web byte limit');
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  return Buffer.concat(chunks);
}

export function canonical(raw: string, base: URL): URL | undefined {
  try {
    const u = new URL(raw, base);
    u.hash = '';
    if (u.origin === base.origin && /^https?:$/.test(u.protocol) && !u.username && !u.password) return u;
  } catch {
    /* malformed href */
  }
}
