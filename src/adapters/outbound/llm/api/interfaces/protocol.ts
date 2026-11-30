export interface ApiModel {
  id: string;
  name?: string;
  display_name?: string;
  supported_parameters?: string[];
  pricing?: { prompt?: string; completion?: string };
}

export interface ApiModelsResponse {
  data: ApiModel[];
  has_more?: boolean;
  last_id?: string;
}

export interface ChatCompletionsResult {
  choices?: {
    finish_reason?: string;
    message: {
      content?: string | null;
      reasoning_details?: unknown[];
      tool_calls?: { id?: string; function?: { name?: string; arguments?: string } }[];
    };
  }[];
  usage?: {
    prompt_tokens?: number;
    completion_tokens?: number;
    prompt_tokens_details?: { cached_tokens?: number };
  };
  error?: unknown;
}

export interface OpenAiResponsesResult {
  status?: string;
  output?: {
    type: string;
    name?: string;
    call_id?: string;
    arguments?: string;
    content?: { type: string; text?: string; refusal?: string }[];
  }[];
  usage?: {
    input_tokens?: number;
    output_tokens?: number;
    input_tokens_details?: { cached_tokens?: number };
  };
}

export type AnthropicContent =
  | { type: 'text'; text: string }
  | { type: 'thinking'; thinking: string; signature: string }
  | { type: 'redacted_thinking'; data: string }
  | { type: 'tool_use'; id: string; name: string; input: Record<string, unknown> }
  | { type: 'tool_result'; tool_use_id: string; content: string };

export interface AnthropicTurn {
  role: 'user' | 'assistant';
  content: AnthropicContent[];
}

export interface AnthropicResult {
  content: AnthropicContent[];
  stop_reason?: string;
  usage?: {
    input_tokens?: number;
    output_tokens?: number;
    cache_creation_input_tokens?: number;
    cache_read_input_tokens?: number;
  };
}
