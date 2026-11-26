import type { FileLayer } from '../../../../../domain/code/interfaces/index.js';
import { CopilotChatProvider } from '../../../llm/copilot/chat-provider.js';
import type { ProviderStore } from '../../../sqlite/provider-store.js';
import {
  BedrockAnalysisService,
  ChatBackedAnalysisService,
  LAYERS,
  MockAnalysisService,
} from '../analysis.js';
import type { AnalysisProvider } from '../interfaces/analysis.js';

export function normalizeLayer(s: unknown): string {
  return typeof s === 'string' && LAYERS.has(s.trim().toLowerCase() as FileLayer)
    ? s.trim().toLowerCase()
    : 'unknown';
}

/** Pull the first JSON object out of a model reply (tolerates fences / prose). */
export function parseAnalysisJson(text: string): { summary: string; concepts: string[]; layer: string } {
  let summary = '';
  let concepts: string[] = [];
  let layer = 'unknown';
  const m = text.match(/\{[\s\S]*\}/);
  if (m) {
    try {
      const o = JSON.parse(m[0]) as { summary?: unknown; concepts?: unknown; layer?: unknown };
      if (typeof o.summary === 'string') summary = o.summary.trim();
      if (Array.isArray(o.concepts))
        concepts = o.concepts
          .map((c) => String(c).trim())
          .filter(Boolean)
          .slice(0, 5);
      layer = normalizeLayer(o.layer);
    } catch {
      /* fall through */
    }
  }
  if (!summary) summary = text.replace(/\s+/g, ' ').trim().slice(0, 160);
  return { summary: summary.slice(0, 200), concepts, layer };
}

/** Build the configured provider, or null when enrichment is not enabled. */
export function createAnalysisService(opts: {
  kind?: string;
  model?: string;
  inference?: boolean;
  /** ProviderStore — required for the `copilot` backend (reads the OAuth token). */
  store?: ProviderStore;
}): AnalysisProvider | null {
  const kind = (opts.kind ?? process.env.CODE_CONTEXT_ANALYSIS ?? '').toLowerCase();
  if (kind === 'mock') return new MockAnalysisService();
  if (kind === 'bedrock') {
    return new BedrockAnalysisService({
      model: opts.model ?? process.env.CODE_CONTEXT_ANALYSIS_MODEL,
      inference: opts.inference ?? process.env.CODE_CONTEXT_ANALYSIS_INFERENCE === '1',
    });
  }
  if (kind === 'copilot') {
    if (!opts.store || !opts.store.getOAuth('copilot')) {
      process.stderr.write('[code-context] Copilot not connected — run: code-context login copilot\n');
      return null;
    }
    const model = opts.model ?? process.env.CODE_CONTEXT_ANALYSIS_MODEL ?? 'gpt-4o-mini';
    return new ChatBackedAnalysisService(new CopilotChatProvider(opts.store, { model }));
  }
  return null;
}
