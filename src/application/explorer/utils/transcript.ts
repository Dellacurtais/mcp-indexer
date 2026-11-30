import type { ChatMessage } from '../../ports/interfaces/chat-provider.js';
export function clamp(s: string, max: number): string {
  return s.length <= max ? s : s.slice(0, max) + `\n…[truncated to ${max} chars]`;
}

function compactArgs(args: Record<string, unknown>): string {
  try {
    const s = JSON.stringify(args);
    return s.length > 140 ? s.slice(0, 137) + '…' : s;
  } catch {
    return '';
  }
}

/**
 * Build a usable report from the accumulated transcript — the guarantee that the
 * explorer NEVER loses its work when the model's synthesis is empty/failed.
 */
export function buildTranscriptReport(task: string, messages: ChatMessage[]): string {
  const callMeta = new Map<string, { name: string; args: Record<string, unknown> }>();
  const notes: string[] = [];
  for (const m of messages) {
    if (m.role !== 'assistant') continue;
    if (m.content && m.content.trim()) notes.push(m.content.trim());
    for (const tc of m.toolCalls ?? []) callMeta.set(tc.id, { name: tc.name, args: tc.arguments ?? {} });
  }

  const sections: string[] = [];
  let n = 0;
  for (const m of messages) {
    if (m.role !== 'tool') continue;
    n++;
    const meta = m.toolCallId ? callMeta.get(m.toolCallId) : undefined;
    const name = meta?.name ?? m.name ?? 'tool';
    const argStr = meta ? compactArgs(meta.args) : '';
    sections.push(`### ${n}. ${name}${argStr ? `(${argStr})` : ''}\n\n${clamp(m.content ?? '', 4_000)}`);
  }

  const head = [
    '# Exploration capture (partial — the model did not return a synthesized report)',
    '',
    `**Task:** ${task}`,
    '',
    `The explorer's final synthesis came back empty, so here is the raw evidence it gathered across ${n} tool call(s). Use it directly.`,
  ];
  if (notes.length) head.push('', '## Explorer notes', ...notes.map((x) => `- ${x}`));
  if (n === 0) {
    head.push(
      '',
      '_(No tool results were gathered — the model returned nothing. Try a faster, non-reasoning model for the explorer.)_',
    );
    return head.join('\n');
  }
  return [...head, '', '## Gathered findings (raw tool outputs)', ...sections].join('\n');
}
