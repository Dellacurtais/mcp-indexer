import { z } from 'zod';
import { INTEGER_VALUE, SEARCH_MODE } from './parameters.js';

export const SOURCE_BODY = z.object({
  name: z.string(),
  source: z.string(),
  depth: INTEGER_VALUE.optional(),
  pages: INTEGER_VALUE.optional(),
});
export const LINK_BODY = z.object({ project: z.string(), enabled: z.boolean().optional() });
export const PROFILE_BODY = z.object({ profile: z.string() }).passthrough();
export const COLLECTION_SEARCH_BODY = z.object({
  query: z.string(),
  mode: SEARCH_MODE.optional(),
  limit: INTEGER_VALUE.optional(),
});
