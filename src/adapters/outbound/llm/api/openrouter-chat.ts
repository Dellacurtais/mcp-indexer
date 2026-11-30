import type {
  ChatMessage,
  ChatOptions,
  ChatProvider,
  ChatResult,
} from '../../../../application/ports/interfaces/chat-provider.js';
import { API_CHAT_PROVIDERS } from '../../../../domain/providers/constants/api-providers.js';
import { apiModelPrice } from '../../../../domain/providers/utils/chat-providers.js';
import { mapFinish, safeJsonParse, toChatMessages, toChatTool } from '../utils/chat-wire.js';
import type { ProviderApiTransport } from './api-transport.js';
import type { ChatCompletionsResult } from './interfaces/protocol.js';

export class OpenRouterChatProvider implements ChatProvider {
  readonly name = 'openrouter';
  readonly model: string;

  constructor(
    private readonly api: ProviderApiTransport,
    model?: string,
  ) {
    this.model = model || API_CHAT_PROVIDERS.openrouter.defaultModel;
  }

  async chat(messages: ChatMessage[], opts?: ChatOptions): Promise<ChatResult> {
    const tools = opts?.tools?.map(toChatTool);
    const response = await this.api.request<ChatCompletionsResult>('/chat/completions', {
      model: this.model,
      messages: toChatMessages(messages, this.name),
      max_tokens: opts?.maxTokens,
      ...(tools?.length
        ? { tools, tool_choice: opts?.toolChoice ?? 'auto', provider: { require_parameters: true } }
        : {}),
    });
    const choice = response?.choices?.[0];
    if (!choice?.message || response.error) throw Error('Resposta inválida do OpenRouter.');
    const toolCalls = (choice.message.tool_calls ?? []).flatMap((call) =>
      call.id && call.function?.name
        ? [{ id: call.id, name: call.function.name, arguments: safeJsonParse(call.function.arguments) }]
        : [],
    );
    return {
      text: choice.message.content ?? '',
      toolCalls: toolCalls.length ? toolCalls : undefined,
      providerContext:
        toolCalls.length && Array.isArray(choice.message.reasoning_details)
          ? { provider: this.name, items: choice.message.reasoning_details }
          : undefined,
      usage: {
        inputTokens: response.usage?.prompt_tokens ?? 0,
        outputTokens: response.usage?.completion_tokens ?? 0,
        cachedInputTokens: response.usage?.prompt_tokens_details?.cached_tokens ?? 0,
      },
      finishReason: mapFinish(choice.finish_reason, toolCalls.length > 0),
    };
  }

  price() {
    return apiModelPrice(this.name, this.model);
  }
}
