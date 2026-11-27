import type {
  ChatMessage,
  FinishReason,
  ToolSpec,
} from '../../../../application/ports/interfaces/chat-provider.js';

export function safeJsonParse(s: string | undefined): Record<string, unknown> {
  if (!s) return {};
  try {
    const o = JSON.parse(s) as unknown;
    return o && typeof o === 'object' ? (o as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

export function mapFinish(reason: string | undefined, hasToolCalls: boolean): FinishReason {
  if (hasToolCalls) return 'tool_calls';
  if (reason === 'length' || reason === 'max_output_tokens' || reason === 'incomplete') return 'length';
  if (reason === 'stop' || reason === 'completed') return 'stop';
  return 'other';
}

export function toChatMessages(messages: ChatMessage[], provider?: 'openrouter'): unknown[] {
  return messages.map((m) => {
    if (m.role === 'tool') return { role: 'tool', tool_call_id: m.toolCallId, content: m.content };
    if (m.role === 'assistant' && m.toolCalls && m.toolCalls.length) {
      return {
        role: 'assistant',
        content: m.content || '',
        ...(provider && m.providerContext?.provider === provider
          ? { reasoning_details: m.providerContext.items }
          : {}),
        tool_calls: m.toolCalls.map((tc) => ({
          id: tc.id,
          type: 'function',
          function: { name: tc.name, arguments: JSON.stringify(tc.arguments ?? {}) },
        })),
      };
    }
    return { role: m.role, content: m.content };
  });
}

export const toChatTool = (s: ToolSpec): unknown => ({
  type: 'function',
  function: { name: s.name, description: s.description, parameters: s.parameters },
});

/** Map our messages into Responses `input` items (function calls/outputs are flat items). */
export function toResponsesInput(messages: ChatMessage[], provider?: 'openai'): unknown[] {
  const input: unknown[] = [];
  for (const m of messages) {
    if (m.role === 'tool') {
      input.push({ type: 'function_call_output', call_id: m.toolCallId, output: m.content });
      continue;
    }
    if (m.role === 'assistant' && m.toolCalls && m.toolCalls.length) {
      if (provider && m.providerContext?.provider === provider) {
        input.push(...m.providerContext.items);
        continue;
      }
      if (m.content && m.content.trim()) input.push({ role: 'assistant', content: m.content });
      for (const tc of m.toolCalls) {
        input.push({
          type: 'function_call',
          call_id: tc.id,
          name: tc.name,
          arguments: JSON.stringify(tc.arguments ?? {}),
        });
      }
      continue;
    }
    input.push({ role: m.role, content: m.content });
  }
  return input;
}

export const toResponsesTool = (s: ToolSpec) => ({
  type: 'function',
  name: s.name,
  description: s.description,
  parameters: s.parameters,
});
