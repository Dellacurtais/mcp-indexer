import type {
  ChatMessage,
  ChatOptions,
  ChatProvider,
  ChatResult,
} from '../../../../application/ports/interfaces/chat-provider.js';
import { API_CHAT_PROVIDERS } from '../../../../domain/providers/constants/api-providers.js';
import { apiModelPrice } from '../../../../domain/providers/utils/chat-providers.js';
import type { ProviderApiTransport } from './api-transport.js';
import { DEFAULT_ANTHROPIC_MAX_TOKENS } from './constants/endpoints.js';
import type { AnthropicResult } from './interfaces/protocol.js';
import { anthropicTurns } from './utils/anthropic-messages.js';

export class AnthropicChatProvider implements ChatProvider {
  readonly name = 'anthropic';
  readonly model: string;

  constructor(
    private readonly api: ProviderApiTransport,
    model?: string,
  ) {
    this.model = model || API_CHAT_PROVIDERS.anthropic.defaultModel;
  }

  async chat(messages: ChatMessage[], opts?: ChatOptions): Promise<ChatResult> {
    const tools = opts?.tools?.map((tool) => ({
      name: tool.name,
      description: tool.description,
      input_schema: tool.parameters,
    }));
    const system = messages
      .filter((message) => message.role === 'system')
      .map((message) => message.content)
      .join('\n\n');
    const response = await this.api.request<AnthropicResult>('/messages', {
      model: this.model,
      max_tokens: opts?.maxTokens ?? DEFAULT_ANTHROPIC_MAX_TOKENS,
      system: system || undefined,
      messages: anthropicTurns(messages),
      ...(tools?.length
        ? {
            tools,
            tool_choice: { type: opts?.toolChoice === 'required' ? 'any' : (opts?.toolChoice ?? 'auto') },
          }
        : {}),
    });
    if (!Array.isArray(response?.content)) throw Error('Resposta inválida da Anthropic API.');
    const toolCalls = response.content.flatMap((part) =>
      part.type === 'tool_use' ? [{ id: part.id, name: part.name, arguments: part.input }] : [],
    );
    const text = response.content.flatMap((part) => (part.type === 'text' ? [part.text] : [])).join('');
    const cachedInputTokens = response.usage?.cache_read_input_tokens ?? 0;
    return {
      text,
      toolCalls: toolCalls.length ? toolCalls : undefined,
      providerContext: toolCalls.length ? { provider: this.name, items: response.content } : undefined,
      usage: {
        inputTokens:
          (response.usage?.input_tokens ?? 0) +
          (response.usage?.cache_creation_input_tokens ?? 0) +
          cachedInputTokens,
        outputTokens: response.usage?.output_tokens ?? 0,
        cachedInputTokens,
      },
      finishReason: toolCalls.length
        ? 'tool_calls'
        : response.stop_reason === 'max_tokens'
          ? 'length'
          : response.stop_reason === 'end_turn' || response.stop_reason === 'stop_sequence'
            ? 'stop'
            : 'other',
    };
  }

  price() {
    return apiModelPrice(this.name, this.model);
  }
}
