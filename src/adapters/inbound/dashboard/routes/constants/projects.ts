import { z } from 'zod';
import { INTEGER_VALUE, SEARCH_MODE } from './parameters.js';

export const REGISTER_PROJECT_BODY = z.object({ rootPath: z.string().optional() });
export const START_INDEX_BODY = z.object({ noEmbeddings: z.boolean().optional() });
export const PROJECT_SEARCH_BODY = z.object({
  projectId: INTEGER_VALUE.optional(),
  rootPath: z.string().optional(),
  query: z.string().optional(),
  type: z.enum(['all', 'files', 'symbols']).optional(),
  mode: SEARCH_MODE.optional(),
  limit: INTEGER_VALUE.optional(),
});
