import type { AwsCredentials } from '../../../../domain/providers/interfaces/bedrock.js';
import type { BedrockRuntime, ConverseRequest, ConverseResponse } from './interfaces/converse.js';
import { credentialKey } from './utils/credential-key.js';
import { openBedrockRuntime } from './utils/runtime-client.js';
import { sendConverse } from './utils/send-converse.js';

export class BedrockRuntimePool {
  private readonly clients = new Map<string, Promise<BedrockRuntime>>();

  async converse(credentials: AwsCredentials, request: ConverseRequest): Promise<ConverseResponse> {
    const key = credentialKey(credentials);
    let runtime = this.clients.get(key);
    if (!runtime) {
      runtime = openBedrockRuntime(credentials).catch((error) => {
        this.clients.delete(key);
        throw error;
      });
      this.clients.set(key, runtime);
    }
    return sendConverse(await runtime, request);
  }
}
