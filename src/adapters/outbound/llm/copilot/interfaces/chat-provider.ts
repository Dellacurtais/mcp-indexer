// ─── /chat/completions wire ─────────────────────────────────────────

export interface OpenAIToolCall {
  id?: string;
  function?: { name?: string; arguments?: string };
}

export interface OpenAIResponse {
  choices?: Array<{
    message?: { content?: string | null; tool_calls?: OpenAIToolCall[] };
    finish_reason?: string;
  }>;
  usage?: {
    prompt_tokens?: number;
    completion_tokens?: number;
    prompt_tokens_details?: { cached_tokens?: number };
  };
}

// ─── /responses wire ────────────────────────────────────────────────

export interface ResponsesOutputItem {
  type?: string;
  role?: string;
  content?: Array<{ type?: string; text?: string }>;
  call_id?: string;
  id?: string;
  name?: string;
  arguments?: string;
  status?: string;
}

export interface ResponsesResponse {
  output?: ResponsesOutputItem[];
  output_text?: string;
  status?: string;
  usage?: {
    input_tokens?: number;
    output_tokens?: number;
    input_tokens_details?: { cached_tokens?: number };
  };
}
