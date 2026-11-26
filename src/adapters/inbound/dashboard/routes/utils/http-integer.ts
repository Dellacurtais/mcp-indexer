import { HTTPException } from 'hono/http-exception';
import { INTEGER_VALUE } from '../constants/parameters.js';

export function httpInteger(value: string | undefined, message: string): number {
  const result = INTEGER_VALUE.safeParse(value);
  if (!result.success)
    throw new HTTPException(400, { res: Response.json({ error: message }, { status: 400 }) });
  return result.data;
}
