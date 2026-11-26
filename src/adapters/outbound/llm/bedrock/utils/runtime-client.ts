import type { AwsCredentials } from '../../../../../domain/providers/interfaces/bedrock.js';
import type { BedrockRuntime, BedrockSdk } from '../interfaces/converse.js';

export async function openBedrockRuntime(creds: AwsCredentials): Promise<BedrockRuntime> {
  let sdk: BedrockSdk;
  try {
    sdk = (await import('@aws-sdk/client-bedrock-runtime')) as unknown as BedrockSdk;
  } catch (error) {
    throw new Error(
      'Bedrock requires @aws-sdk/client-bedrock-runtime. Install with: pnpm add @aws-sdk/client-bedrock-runtime',
      { cause: error },
    );
  }
  const credentials =
    creds.accessKeyId && creds.secretAccessKey
      ? {
          accessKeyId: creds.accessKeyId,
          secretAccessKey: creds.secretAccessKey,
          sessionToken: creds.sessionToken,
        }
      : undefined;
  return { sdk, client: new sdk.BedrockRuntimeClient({ region: creds.region, credentials }) };
}
