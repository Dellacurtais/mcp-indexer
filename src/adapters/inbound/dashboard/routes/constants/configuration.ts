import { z } from 'zod';
import type { BedrockTestInput } from '../interfaces/configuration.js';

export const SETTINGS_BODY = z.record(z.string());
export const BEDROCK_TEST_BODY = z.object({
  region: z.string().optional(),
  accessKeyId: z.string().optional(),
  secretAccessKey: z.string().optional(),
  sessionToken: z.string().optional(),
  model: z.string().optional(),
  inference: z.boolean().optional(),
}) satisfies z.ZodType<BedrockTestInput>;
