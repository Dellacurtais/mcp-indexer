import type {
  ChatMessage,
  ChatOptions,
  ChatProvider,
  ChatResult,
  FinishReason,
} from '../../../../application/ports/interfaces/chat-provider.js';
import type { AwsCredentials } from '../../../../domain/providers/interfaces/bedrock.js';
import type { BedrockRuntimePool } from './runtime-pool.js';
import type { BedrockChatOptions } from './interfaces/chat-provider.js';
import { priceFor } from './utils/model-pricing.js';
import { resolveModelId } from '../../../../domain/providers/utils/bedrock-model.js';

export class BedrockChatProvider implements ChatProvider {
  readonly name = 'bedrock';
  readonly model: string;
  private readonly creds: AwsCredentials;

  constructor(
    opts: BedrockChatOptions,
    private readonly runtimes: BedrockRuntimePool,
  ) {
    const region = opts.region ?? process.env.AWS_REGION ?? process.env.AWS_DEFAULT_REGION ?? 'us-east-1';
    // Default to a cheap, tool-capable model — the explorer's whole point.
    this.model = resolveModelId(opts.model ?? 'amazon.nova-lite-v1:0', region, opts.inference ?? false);
    this.creds = { region };
    if (opts.accessKeyId && opts.secretAccessKey) {
      this.creds.accessKeyId = opts.accessKeyId;
      this.creds.secretAccessKey = opts.secretAccessKey;
      this.creds.sessionToken = opts.sessionToken;
    }
  }

  async chat(messages: ChatMessage[], opts?: ChatOptions): Promise<ChatResult> {
    const r = await this.runtimes.converse(this.creds, {
      modelId: this.model,
      messages,
      tools: opts?.tools,
      toolChoice: opts?.toolChoice,
      maxTokens: opts?.maxTokens,
      temperature: opts?.temperature,
    });
    const finishReason: FinishReason =
      r.stopReason === 'tool_use' ? 'tool_calls' : r.stopReason === 'max_tokens' ? 'length' : 'stop';
    return { text: r.text, toolCalls: r.toolCalls, usage: r.usage, finishReason };
  }

  price(): { inPerMTok: number; outPerMTok: number } {
    return priceFor(this.model);
  }
}
export type { BedrockChatOptions } from './interfaces/chat-provider.js';
