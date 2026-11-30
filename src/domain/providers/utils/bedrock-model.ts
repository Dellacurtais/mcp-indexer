import { RESOLVED_BEDROCK_MODEL } from '../constants/bedrock.js';

/** Prepend the region inference-profile prefix unless the id already carries one. */
export function resolveModelId(model: string, region: string, inference: boolean): string {
  if (RESOLVED_BEDROCK_MODEL.test(model)) return model;
  if (!inference) return model;
  const prefix = region.startsWith('eu') ? 'eu' : region.startsWith('ap') ? 'apac' : 'us';
  return `${prefix}.${model}`;
}
