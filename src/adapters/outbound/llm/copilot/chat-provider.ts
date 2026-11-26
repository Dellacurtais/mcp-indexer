import type { ProviderStore } from '../../sqlite/provider-store.js';
import type {
  ChatMessage,
  ChatOptions,
  ChatProvider,
  ChatResult,
  ChatUsage,
  ToolCall,
} from '../interfaces/chat-provider.js';
import { DEFAULT_BASE, responsesOnly } from './constants/chat-provider.js';
import type { OpenAIResponse, ResponsesResponse } from './interfaces/chat-provider.js';
import { copilotHeaders, getStoredCopilotEndpoints, refreshIfExpired } from './oauth.js';
import {
  isUnsupportedApi,
  mapFinish,
  safeJsonParse,
  toChatMessages,
  toChatTool,
  toResponsesInput,
  toResponsesTool,
} from './utils/chat-provider.js';

export class CopilotChatProvider implements ChatProvider {
  readonly name = 'copilot';
  readonly model: string;
  private providerId: string;

  constructor(
    private store: ProviderStore,
    opts: { model?: string; providerId?: string } = {},
  ) {
    this.model = opts.model ?? 'gpt-4o-mini';
    this.providerId = opts.providerId ?? 'copilot';
  }

  private async creds(): Promise<{ token: string; baseURL: string }> {
    const token = await refreshIfExpired(this.store, this.providerId);
    if (!token) throw new Error('Copilot not connected — run: code-context login copilot');
    const baseURL = getStoredCopilotEndpoints(this.store, this.providerId) ?? DEFAULT_BASE;
    return { token, baseURL };
  }

  async chat(messages: ChatMessage[], opts?: ChatOptions): Promise<ChatResult> {
    const { token, baseURL } = await this.creds();
    if (responsesOnly.has(this.model)) return this.viaResponses(token, baseURL, messages, opts);
    try {
      return await this.viaChatCompletions(token, baseURL, messages, opts);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      if (isUnsupportedApi(msg)) {
        responsesOnly.add(this.model); // this model needs /responses — remember it
        return this.viaResponses(token, baseURL, messages, opts);
      }
      throw e;
    }
  }

  private async viaChatCompletions(
    token: string,
    baseURL: string,
    messages: ChatMessage[],
    opts?: ChatOptions,
  ): Promise<ChatResult> {
    const body: Record<string, unknown> = { model: this.model, messages: toChatMessages(messages) };
    if (opts?.maxTokens != null) body.max_tokens = opts.maxTokens;
    if (opts?.temperature != null) body.temperature = opts.temperature;
    if (opts?.tools && opts.tools.length) {
      body.tools = opts.tools.map(toChatTool);
      if (opts.toolChoice && opts.toolChoice !== 'auto')
        body.tool_choice = opts.toolChoice === 'required' ? 'required' : 'none';
    }
    const r = await fetch(`${baseURL}/chat/completions`, {
      method: 'POST',
      headers: { ...copilotHeaders(token), 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    if (!r.ok) throw new Error(`Copilot chat failed: HTTP ${r.status} ${await r.text()}`);
    const data = (await r.json()) as OpenAIResponse;
    const choice = data.choices?.[0];
    const msg = choice?.message ?? {};
    const text = typeof msg.content === 'string' ? msg.content : '';
    const toolCalls: ToolCall[] = (msg.tool_calls ?? [])
      .filter((tc) => tc.function?.name)
      .map((tc) => ({
        id: tc.id ?? '',
        name: tc.function!.name as string,
        arguments: safeJsonParse(tc.function?.arguments),
      }));
    const usage: ChatUsage = {
      inputTokens: data.usage?.prompt_tokens ?? 0,
      outputTokens: data.usage?.completion_tokens ?? 0,
      cachedInputTokens: data.usage?.prompt_tokens_details?.cached_tokens ?? 0,
    };
    return {
      text,
      toolCalls: toolCalls.length ? toolCalls : undefined,
      usage,
      finishReason: mapFinish(choice?.finish_reason, toolCalls.length > 0),
    };
  }

  private async viaResponses(
    token: string,
    baseURL: string,
    messages: ChatMessage[],
    opts?: ChatOptions,
  ): Promise<ChatResult> {
    const body: Record<string, unknown> = { model: this.model, input: toResponsesInput(messages) };
    if (opts?.maxTokens != null) body.max_output_tokens = opts.maxTokens;
    // temperature is intentionally omitted: many responses-only models are
    // reasoning models that reject a non-default temperature.
    if (opts?.tools && opts.tools.length) {
      body.tools = opts.tools.map(toResponsesTool);
      body.tool_choice = opts.toolChoice && opts.toolChoice !== 'auto' ? opts.toolChoice : 'auto';
    }
    const r = await fetch(`${baseURL}/responses`, {
      method: 'POST',
      headers: { ...copilotHeaders(token), 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    if (!r.ok) throw new Error(`Copilot responses failed: HTTP ${r.status} ${await r.text()}`);
    const data = (await r.json()) as ResponsesResponse;
    let text = '';
    const toolCalls: ToolCall[] = [];
    for (const item of data.output ?? []) {
      if (item.type === 'function_call' && item.name) {
        toolCalls.push({
          id: item.call_id ?? item.id ?? '',
          name: item.name,
          arguments: safeJsonParse(item.arguments),
        });
      } else if (item.type === 'message' || item.role === 'assistant') {
        // Collect ANY text content part (not only type==='output_text') — reasoning
        // models vary the part type, and missing this is how a wrap-up came back blank.
        for (const p of item.content ?? []) if (typeof p.text === 'string') text += p.text;
      }
    }
    if (!text && typeof data.output_text === 'string') text = data.output_text;
    const usage: ChatUsage = {
      inputTokens: data.usage?.input_tokens ?? 0,
      outputTokens: data.usage?.output_tokens ?? 0,
      cachedInputTokens: data.usage?.input_tokens_details?.cached_tokens ?? 0,
    };
    return {
      text,
      toolCalls: toolCalls.length ? toolCalls : undefined,
      usage,
      finishReason: mapFinish(data.status, toolCalls.length > 0),
    };
  }

  price(): { inPerMTok: number; outPerMTok: number } {
    return { inPerMTok: 0, outPerMTok: 0 };
  }
}
