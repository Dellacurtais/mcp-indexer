import { createHash } from 'node:crypto';
import type { AwsCredentials } from '../../../../../domain/providers/interfaces/bedrock.js';

export function credentialKey(creds: AwsCredentials): string {
  return createHash('sha256')
    .update(JSON.stringify([creds.region, creds.accessKeyId, creds.secretAccessKey, creds.sessionToken]))
    .digest('hex');
}
