import type {
  ChatMessage,
  ChatOptions,
  ChatProvider,
  ChatResult,
} from '../../../../application/ports/interfaces/chat-provider.js';
import { API_CHAT_PROVIDERS } from '../../../../domain/providers/constants/api-providers.js';
import { apiModelPrice } from '../../../../domain/providers/utils/chat-providers.js';
import { mapFinish, safeJsonParse, toResponsesInput, toResponsesTool } from '../utils/chat-wire.js';
import type { ProviderApiTransport } from './api-transport.js';
import type { OpenAiResponsesResult } from './interfaces/protocol.js';

export class OpenAiChatProvider implements ChatProvider {
  readonly name = 'openai';
  readonly model: string;

  constructor(
    private readonly api: ProviderApiTransport,
    model?: string,
  ) {
    this.model = model || API_CHAT_PROVIDERS.openai.defaultModel;
  }

  async chat(messages: ChatMessage[], opts?: ChatOptions): Promise<ChatResult> {
    const tools = opts?.tools?.map((tool) => ({ ...toResponsesTool(tool), strict: false }));
    const response = await this.api.request<OpenAiResponsesResult>('/responses', {
      model: this.model,
      store: false,
      input: toResponsesInput(messages, this.name),
      ...(tools?.length ? { include: ['reasoning.encrypted_content'] } : {}),
      max_output_tokens: opts?.maxTokens,
      ...(tools?.length ? { tools, tool_choice: opts?.toolChoice ?? 'auto' } : {}),
    });
    if (!Array.isArray(response?.output) || response.status === 'failed')
      throw Error('Resposta inválida da OpenAI API.');
    const toolCalls = response.output.flatMap((item) =>
      item.type === 'function_call' && item.name && item.call_id
        ? [{ id: item.call_id, name: item.name, arguments: safeJsonParse(item.arguments) }]
        : [],
    );
    const text = response.output
      .flatMap((item) =>
        item.type === 'message' ? (item.content ?? []).map((part) => part.text ?? part.refusal ?? '') : [],
      )
      .join('');
    return {
      text,
      toolCalls: toolCalls.length ? toolCalls : undefined,
      providerContext: toolCalls.length ? { provider: this.name, items: response.output } : undefined,
      usage: {
        inputTokens: response.usage?.input_tokens ?? 0,
        outputTokens: response.usage?.output_tokens ?? 0,
        cachedInputTokens: response.usage?.input_tokens_details?.cached_tokens ?? 0,
      },
      finishReason: mapFinish(response.status, toolCalls.length > 0),
    };
  }

  price() {
    return apiModelPrice(this.name, this.model);
  }
}
