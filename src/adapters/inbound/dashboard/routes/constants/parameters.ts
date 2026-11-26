import { z } from 'zod';

export const INTEGER_VALUE = z
  .union([z.number(), z.string().trim().min(1)])
  .pipe(z.coerce.number().int().safe());
export const SEARCH_MODE = z.enum(['auto', 'fts', 'vector', 'hybrid']);
