import { randomUUID } from 'node:crypto';
import type {
  ChatMessage,
  ChatOptions,
  ChatProvider,
  ChatResult,
  ChatUsage,
} from '../../../../application/ports/interfaces/chat-provider.js';
import { CHATGPT_PLAN_PRICE } from '../../../../domain/providers/constants/api-providers.js';
import { safeJsonParse } from '../utils/chat-wire.js';
import { CodexAccountSession } from './codex-account-session.js';
import type { CodexProcess } from './codex-process.js';
import type { CodexRpc } from './codex-rpc.js';
import { CODEX_TURN_TIMEOUT_MS } from './constants/codex.js';
import { CODEX_MODEL_LABEL, CODEX_TOOL_JSON_SCHEMA, CODEX_TURN_INSTRUCTIONS } from './constants/turn.js';
import type { CodexItemCompleted, CodexTurnState } from './interfaces/protocol.js';

export class CodexChatProvider implements ChatProvider {
  readonly name = 'chatgpt';

  constructor(
    private readonly process: Pick<CodexProcess, 'open' | 'cwd'>,
    private readonly modelId?: string,
  ) {}

  get model(): string {
    return this.modelId || CODEX_MODEL_LABEL;
  }

  async chat(messages: ChatMessage[], options?: ChatOptions): Promise<ChatResult> {
    const rpc = await this.process.open();
    try {
      if ((await new CodexAccountSession(rpc).status()).status !== 'connected')
        throw Error('Conecte a conta ChatGPT em Configuração no painel.');
      const { thread } = await rpc.request<{ thread: { id: string } }>('thread/start', {
        model: this.modelId || undefined,
        cwd: this.process.cwd,
        ephemeral: true,
        sandbox: 'read-only',
        approvalPolicy: 'never',
        developerInstructions: CODEX_TURN_INSTRUCTIONS,
      });
      return await this.turn(rpc, thread.id, messages, options);
    } finally {
      await rpc.close();
    }
  }

  private async turn(
    rpc: CodexRpc,
    threadId: string,
    messages: ChatMessage[],
    options?: ChatOptions,
  ): Promise<ChatResult> {
    const tools = options?.toolChoice === 'none' ? [] : (options?.tools ?? []);
    let text = '';
    let usage: ChatUsage = { inputTokens: 0, outputTokens: 0 };
    const off = rpc.on(({ method, params }) => {
      if (params?.threadId !== threadId) return;
      if (method === 'item/completed') {
        const { item } = params as unknown as CodexItemCompleted;
        if (item?.type === 'agentMessage' && item.text) text = item.text;
      } else if (method === 'thread/tokenUsage/updated') {
        const tokens = (params.tokenUsage as { total?: ChatUsage } | undefined)?.total;
        if (tokens) usage = tokens;
      }
    });
    const completion = rpc.waitFor<CodexTurnState>(
      'turn/completed',
      (event) => event.threadId === threadId,
      CODEX_TURN_TIMEOUT_MS,
    );
    void completion.result.catch(() => {});
    try {
      await rpc.request('turn/start', {
        threadId,
        input: [
          {
            type: 'text',
            text: JSON.stringify({
              messages,
              tools,
              toolChoice: options?.toolChoice,
              maxTokens: options?.maxTokens,
            }),
            text_elements: [],
          },
        ],
        ...(tools.length ? { outputSchema: CODEX_TOOL_JSON_SCHEMA } : {}),
      });
      const { turn } = await completion.result;
      if (turn.status !== 'completed')
        throw Error('A consulta com ChatGPT pelo Codex terminou com status ' + turn.status + '.');
      if (!tools.length) return { text, usage, finishReason: 'stop' };
      const answer = safeJsonParse(text);
      if (typeof answer.text !== 'string')
        throw Error('O Codex retornou uma resposta fora do formato esperado.');
      const call = tools.find((tool) => tool.name === answer.tool);
      if (answer.tool && !call) throw Error('O Codex solicitou uma ferramenta indisponível.');
      if (!call) return { text: answer.text, usage, finishReason: 'stop' };
      return {
        text: answer.text,
        toolCalls: [
          {
            id: randomUUID(),
            name: call.name,
            arguments: safeJsonParse(
              typeof answer.argumentsJson === 'string' ? answer.argumentsJson : undefined,
            ),
          },
        ],
        usage,
        finishReason: 'tool_calls',
      };
    } finally {
      completion.cancel();
      off();
    }
  }

  price() {
    return CHATGPT_PLAN_PRICE;
  }
}
