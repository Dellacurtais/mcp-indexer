import type { ChatMessage } from '../../../../../application/ports/interfaces/chat-provider.js';
import type { AnthropicContent, AnthropicTurn } from '../interfaces/protocol.js';

export function anthropicTurns(messages: ChatMessage[]): AnthropicTurn[] {
  const turns: AnthropicTurn[] = [];
  for (const message of messages) {
    if (message.role === 'system') continue;
    const role = message.role === 'assistant' ? 'assistant' : 'user';
    const content: AnthropicContent[] = [];
    if (message.role === 'assistant' && message.providerContext?.provider === 'anthropic') {
      content.push(...(message.providerContext.items as AnthropicContent[]));
    } else if (message.role === 'tool' && message.toolCallId) {
      content.push({ type: 'tool_result', tool_use_id: message.toolCallId, content: message.content });
    } else {
      if (message.content) content.push({ type: 'text', text: message.content });
      for (const call of message.toolCalls ?? []) {
        content.push({ type: 'tool_use', id: call.id, name: call.name, input: call.arguments });
      }
    }
    if (!content.length) continue;
    const previous = turns.at(-1);
    if (previous?.role === role) previous.content.push(...content);
    else turns.push({ role, content });
  }
  return turns;
}
