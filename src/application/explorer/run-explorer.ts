import type { ChatMessage, ChatResult, ChatUsage, ToolSpec } from '../ports/interfaces/chat-provider.js';
import { EXPLORER_TOOLSET, TRAIL_SNIPPET } from './constants/explorer.js';
import { EXPLORER_SYSTEM, WRAP_UP_INSTRUCTION } from './constants/explorer-prompt.js';
import type {
  ExplorerDeps,
  ExplorerOptions,
  ExplorerResult,
  ExplorerStop,
  ToolCallRecord,
} from '../ports/interfaces/exploration.js';
import { clamp, buildTranscriptReport } from './utils/transcript.js';
import { errorMessage } from '../providers/utils/error-message.js';
import { EXPLORER_LIMITS } from '../../domain/explorer/constants/limits.js';
import type { ExplorerTool } from '../ports/interfaces/exploration.js';
export { EXPLORER_TOOLSET } from './constants/explorer.js';
export type {
  ExplorerDeps,
  ExplorerOptions,
  ExplorerResult,
  ExplorerStop,
  ToolCallRecord,
} from '../ports/interfaces/exploration.js';

export async function runExplorer(
  deps: ExplorerDeps,
  task: string,
  opts: ExplorerOptions = {},
): Promise<ExplorerResult> {
  const toolset = opts.toolset ?? EXPLORER_TOOLSET;
  const maxToolCalls = opts.maxToolCalls ?? EXPLORER_LIMITS.maxToolCalls;
  const budgetUsd = opts.budgetUsd ?? EXPLORER_LIMITS.budgetUsd;
  const maxTokens = opts.maxTokens ?? EXPLORER_LIMITS.maxTokens;
  const reportTokens = Math.max(maxTokens, opts.reportTokens ?? EXPLORER_LIMITS.reportTokens);
  const toolOutputChars = opts.toolOutputChars ?? EXPLORER_LIMITS.toolOutputChars;
  const timeoutMs = opts.timeoutMs ?? EXPLORER_LIMITS.timeoutMs;
  const onProgress = opts.onProgress ?? (() => {});

  const startedAt = Date.now();
  const toolByName = new Map<string, ExplorerTool>();
  for (const name of toolset) {
    const t = deps.tools.get(name);
    if (t) toolByName.set(name, t);
  }
  const tools: ToolSpec[] = [...toolByName.values()].map((t) => t.spec);

  // Wall-clock guard (the MCP request may not hand us a signal).
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), timeoutMs);
  if (typeof timer.unref === 'function') timer.unref();

  const messages: ChatMessage[] = [
    { role: 'system', content: EXPLORER_SYSTEM },
    { role: 'user', content: task },
  ];

  const price = deps.provider.price();
  let calls = 0;
  let spentUsd = 0;
  const usage = { inputTokens: 0, outputTokens: 0, cachedInputTokens: 0 };
  const trail: ToolCallRecord[] = [];
  const recent: string[] = [];

  const accrue = (u: ChatUsage): void => {
    usage.inputTokens += u.inputTokens;
    usage.outputTokens += u.outputTokens;
    usage.cachedInputTokens += u.cachedInputTokens ?? 0;
    spentUsd += (u.inputTokens / 1e6) * price.inPerMTok + (u.outputTokens / 1e6) * price.outPerMTok;
  };

  const done = (report: string, reason: ExplorerStop): ExplorerResult => {
    clearTimeout(timer);
    return {
      report,
      toolCalls: calls,
      spentUsd,
      usage,
      trail,
      durationMs: Date.now() - startedAt,
      stopReason: reason,
    };
  };

  // Wrap-up: ask for the report with a bigger budget + one retry; ALWAYS fall back
  // to the transcript so a blank/failed synthesis never loses the gathered work.
  const finalize = async (reason: ExplorerStop): Promise<ExplorerResult> => {
    const wrap = async (instruction: string): Promise<string> => {
      messages.push({ role: 'user', content: instruction });
      const res = await deps.provider.chat(messages, { maxTokens: reportTokens });
      accrue(res.usage);
      return (res.text ?? '').trim();
    };
    let text = '';
    try {
      text = await wrap(WRAP_UP_INSTRUCTION);
      if (!text) {
        text = await wrap(
          'Output the final report NOW as plain markdown using the required sections. Do not call tools or reason further.',
        );
      }
    } catch (e) {
      onProgress({ type: 'turn', detail: `wrap-up error: ${errorMessage(e)}`, calls });
    }
    return done(text || buildTranscriptReport(task, messages), reason);
  };

  // eslint-disable-next-line no-constant-condition
  while (true) {
    if (opts.signal?.aborted) return finalize('aborted');
    if (ac.signal.aborted) return finalize('timeout');

    let res: ChatResult;
    try {
      res = await deps.provider.chat(messages, { tools, maxTokens });
    } catch (e) {
      // Preserve whatever was gathered + surface the error.
      const report = `Explorer error: ${errorMessage(e)}\n\n` + buildTranscriptReport(task, messages);
      return done(report, 'error');
    }
    accrue(res.usage);
    onProgress({ type: 'turn', detail: res.finishReason, calls });

    if (!res.toolCalls || res.toolCalls.length === 0) {
      const report = (res.text ?? '').trim() || buildTranscriptReport(task, messages);
      return done(report, 'final');
    }

    messages.push({
      role: 'assistant',
      content: res.text,
      toolCalls: res.toolCalls,
      providerContext: res.providerContext,
    });

    for (const tc of res.toolCalls) {
      calls++;
      onProgress({ type: 'tool', detail: tc.name, calls });
      const sig = `${tc.name}:${JSON.stringify(tc.arguments ?? {})}`;
      recent.push(sig);
      if (recent.length > 6) recent.shift();

      const tStart = Date.now();
      const tool = toolByName.get(tc.name);
      let output: string;
      let ok = true;
      if (!tool) {
        output = `error: tool "${tc.name}" is not available to the explorer (read-only toolset only).`;
        ok = false;
      } else {
        try {
          const args = { ...(tc.arguments ?? {}), project_name: deps.projectName };
          const produced = await tool.execute(args);
          output = clamp(typeof produced === 'string' ? produced : String(produced), toolOutputChars);
        } catch (e) {
          output = `error: ${errorMessage(e)}`;
          ok = false;
        }
      }
      trail.push({
        name: tc.name,
        args: tc.arguments ?? {},
        ms: Date.now() - tStart,
        ok,
        outputBytes: output.length,
        snippet: clamp(output, TRAIL_SNIPPET),
      });
      messages.push({ role: 'tool', toolCallId: tc.id, name: tc.name, content: output });
    }

    if (calls >= maxToolCalls) return finalize('max-calls');
    if (spentUsd >= budgetUsd) return finalize('budget');
    if (recent.length >= 3) {
      const last3 = recent.slice(-3);
      if (last3.every((s) => s === last3[0])) return finalize('no-progress');
    }
  }
}
