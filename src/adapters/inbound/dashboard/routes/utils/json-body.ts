import type { Context } from 'hono';
import { HTTPException } from 'hono/http-exception';
import type { output, ZodTypeAny } from 'zod';

export async function jsonBody<Schema extends ZodTypeAny>(
  request: Context,
  schema: Schema,
): Promise<output<Schema>> {
  const text = await request.req.text();
  let value: unknown = {};
  if (text.trim()) {
    try {
      value = JSON.parse(text);
    } catch {
      throw new HTTPException(400, { res: Response.json({ error: 'Malformed JSON' }, { status: 400 }) });
    }
  }
  const parsed = schema.safeParse(value);
  if (!parsed.success)
    throw new HTTPException(400, { res: Response.json({ error: 'Invalid request body' }, { status: 400 }) });
  return parsed.data;
}
