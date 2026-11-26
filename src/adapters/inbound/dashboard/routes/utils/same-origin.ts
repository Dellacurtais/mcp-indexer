import type { MiddlewareHandler } from 'hono';

export const sameOriginWrite: MiddlewareHandler = async (c, next) => {
  const origin = c.req.header('Origin');
  if (c.req.method !== 'GET' && origin && new URL(origin).origin !== new URL(c.req.url).origin)
    return c.json({ error: 'Origin mismatch' }, 403);
  await next();
};
