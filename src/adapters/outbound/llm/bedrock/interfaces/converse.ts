import type {
  ChatMessage,
  ChatUsage,
  ToolCall,
  ToolSpec,
} from '../../../../../application/ports/interfaces/chat-provider.js';

export interface BedrockRuntime {
  client: ConverseClient;
  sdk: BedrockSdk;
}

export interface ConverseClient {
  destroy(): void;
  send: (cmd: unknown) => Promise<{
    output?: { message?: { content?: Array<Record<string, unknown>> } };
    usage?: { inputTokens?: number; outputTokens?: number; cacheReadInputTokens?: number };
    stopReason?: string;
  }>;
}

export interface BedrockSdk {
  BedrockRuntimeClient: new (cfg: unknown) => ConverseClient;
  ConverseCommand: new (input: unknown) => unknown;
}

export interface ConverseRequest {
  modelId: string;
  system?: string;
  messages: ChatMessage[];
  tools?: ToolSpec[];
  toolChoice?: 'auto' | 'none' | 'required';
  maxTokens?: number;
  temperature?: number;
}

export interface ConverseResponse {
  text: string;
  toolCalls?: ToolCall[];
  usage: ChatUsage;
  stopReason: string;
}

export interface BedrockBlock {
  text?: string;
  toolUse?: { toolUseId: string; name: string; input?: Record<string, unknown> };
  toolResult?: { toolUseId: string; content: Array<{ text: string }> };
}

export interface BedrockMsg {
  role: 'user' | 'assistant';
  content: BedrockBlock[];
}
