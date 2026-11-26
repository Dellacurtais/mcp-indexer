import { humanizeBedrockError } from '../../llm/bedrock/utils/bedrock-error.js';
import { priceFor } from '../../llm/bedrock/utils/model-pricing.js';
import { resolveModelId } from '../../../../domain/providers/utils/bedrock-model.js';
import type { ChatProvider } from '../../../../application/ports/interfaces/chat-provider.js';
import { ANALYZE_SYSTEM, SYNTH_SYSTEM } from './constants/analysis.js';
import type {
  AnalysisItem,
  AnalysisProvider,
  AnalysisResult,
  BedrockSdk,
  ConverseClient,
  ProjectSynthesis,
} from './interfaces/analysis.js';
import { parseAnalysisJson } from './utils/analysis.js';
export { LAYERS } from './constants/analysis.js';

// Re-export the Bedrock helpers (moved to the @ctx/llm leaf to avoid an
// llm<->indexer cycle) so existing importers of this module keep working.
export { humanizeBedrockError, priceFor, resolveModelId };

export class BedrockAnalysisService implements AnalysisProvider {
  readonly name = 'bedrock';
  readonly model: string;
  private region: string;
  private credentials?: { accessKeyId: string; secretAccessKey: string; sessionToken?: string };
  private clientPromise: Promise<{ client: ConverseClient; sdk: BedrockSdk }> | null = null;

  constructor(opts: {
    model?: string;
    region?: string;
    inference?: boolean;
    accessKeyId?: string;
    secretAccessKey?: string;
    sessionToken?: string;
  }) {
    this.region = opts.region ?? process.env.AWS_REGION ?? process.env.AWS_DEFAULT_REGION ?? 'us-east-1';
    const raw = opts.model ?? 'amazon.titan-text-express-v1';
    this.model = resolveModelId(raw, this.region, opts.inference ?? false);
    if (opts.accessKeyId && opts.secretAccessKey) {
      this.credentials = {
        accessKeyId: opts.accessKeyId,
        secretAccessKey: opts.secretAccessKey,
        sessionToken: opts.sessionToken,
      };
    }
  }

  private async getClient(): Promise<{ client: ConverseClient; sdk: BedrockSdk }> {
    if (!this.clientPromise) {
      this.clientPromise = (async () => {
        let sdk: BedrockSdk;
        try {
          const modName = '@aws-sdk/client-bedrock-runtime';
          sdk = (await import(/* @vite-ignore */ modName)) as unknown as BedrockSdk;
        } catch (e) {
          throw new Error(
            'Bedrock enrichment requires @aws-sdk/client-bedrock-runtime. Install with: ' +
              `pnpm add @aws-sdk/client-bedrock-runtime (${(e as Error).message})`,
          );
        }
        const client = new sdk.BedrockRuntimeClient({ region: this.region, credentials: this.credentials });
        return { client, sdk };
      })();
    }
    return this.clientPromise;
  }

  async analyze(item: AnalysisItem): Promise<AnalysisResult> {
    const { client, sdk } = await this.getClient();
    const user = `File: ${item.path} (${item.language})\n\n\`\`\`\n${item.content}\n\`\`\``;
    const cmd = new sdk.ConverseCommand({
      modelId: this.model,
      system: [{ text: ANALYZE_SYSTEM }],
      messages: [{ role: 'user', content: [{ text: user }] }],
      inferenceConfig: { maxTokens: 300, temperature: 0 },
    });
    let resp;
    try {
      resp = await client.send(cmd);
    } catch (e) {
      throw new Error(humanizeBedrockError(e, this.model));
    }
    const text = (resp.output?.message?.content ?? []).map((c) => c.text ?? '').join('');
    const parsed = parseAnalysisJson(text);
    return {
      summary: parsed.summary,
      concepts: parsed.concepts,
      layer: parsed.layer,
      inputTokens: resp.usage?.inputTokens ?? 0,
      outputTokens: resp.usage?.outputTokens ?? 0,
    };
  }

  async synthesize(
    projectName: string,
    files: Array<{ path: string; summary: string; layer: string }>,
  ): Promise<ProjectSynthesis> {
    const { client, sdk } = await this.getClient();
    const list = files.map((f) => `- ${f.path} — ${f.summary} [${f.layer}]`).join('\n');
    const cmd = new sdk.ConverseCommand({
      modelId: this.model,
      system: [{ text: SYNTH_SYSTEM }],
      messages: [{ role: 'user', content: [{ text: `Project: ${projectName}\n\nKey files:\n${list}` }] }],
      inferenceConfig: { maxTokens: 400, temperature: 0.2 },
    });
    let resp;
    try {
      resp = await client.send(cmd);
    } catch (e) {
      throw new Error(humanizeBedrockError(e, this.model));
    }
    const text = (resp.output?.message?.content ?? [])
      .map((c) => c.text ?? '')
      .join('')
      .trim();
    return { text, inputTokens: resp.usage?.inputTokens ?? 0, outputTokens: resp.usage?.outputTokens ?? 0 };
  }

  price(): { inPerMTok: number; outPerMTok: number } {
    return priceFor(this.model);
  }
}

// ─── Chat-backed (any ChatProvider: Copilot, Bedrock, …) ────────

/**
 * Adapts any ChatProvider into an AnalysisProvider by prompting it with the
 * same analyze/synthesize system prompts the Bedrock path uses. This is how
 * enrich runs on the user's Copilot subscription (zero per-token cost).
 */
export class ChatBackedAnalysisService implements AnalysisProvider {
  readonly name: string;
  readonly model: string;

  constructor(private chat: ChatProvider) {
    this.name = chat.name;
    this.model = chat.model;
  }

  async analyze(item: AnalysisItem): Promise<AnalysisResult> {
    const user = `File: ${item.path} (${item.language})\n\n\`\`\`\n${item.content}\n\`\`\``;
    const r = await this.chat.chat(
      [
        { role: 'system', content: ANALYZE_SYSTEM },
        { role: 'user', content: user },
      ],
      { maxTokens: 300, temperature: 0 },
    );
    const parsed = parseAnalysisJson(r.text);
    return {
      summary: parsed.summary,
      concepts: parsed.concepts,
      layer: parsed.layer,
      inputTokens: r.usage.inputTokens,
      outputTokens: r.usage.outputTokens,
    };
  }

  async synthesize(
    projectName: string,
    files: Array<{ path: string; summary: string; layer: string }>,
  ): Promise<ProjectSynthesis> {
    const list = files.map((f) => `- ${f.path} — ${f.summary} [${f.layer}]`).join('\n');
    const r = await this.chat.chat(
      [
        { role: 'system', content: SYNTH_SYSTEM },
        { role: 'user', content: `Project: ${projectName}\n\nKey files:\n${list}` },
      ],
      { maxTokens: 400, temperature: 0.2 },
    );
    return { text: r.text.trim(), inputTokens: r.usage.inputTokens, outputTokens: r.usage.outputTokens };
  }

  price(): { inPerMTok: number; outPerMTok: number } {
    return this.chat.price();
  }
}

// ─── Mock (offline preview / pipeline test) ─────────────────────

export class MockAnalysisService implements AnalysisProvider {
  readonly name = 'mock';
  readonly model = 'mock';

  async analyze(item: AnalysisItem): Promise<AnalysisResult> {
    const firstLine = (item.content.split('\n').find((l) => l.trim()) ?? '').trim().slice(0, 90);
    const base = item.path.replace(/\\/g, '/').split('/').pop() ?? item.path;
    return {
      summary: `[mock] ${item.language} ${base}: ${firstLine}`.slice(0, 160),
      concepts: item.path.replace(/\\/g, '/').split('/').filter(Boolean).slice(-3),
      layer: 'unknown',
      inputTokens: Math.ceil(item.content.length / 4),
      outputTokens: 24,
    };
  }

  async synthesize(
    projectName: string,
    files: Array<{ path: string; summary: string; layer: string }>,
  ): Promise<ProjectSynthesis> {
    const layers = [...new Set(files.map((f) => f.layer))].join(', ');
    return {
      text: `[mock] ${projectName}: ${files.length} key files spanning ${layers}.`,
      inputTokens: 40,
      outputTokens: 24,
    };
  }

  price(): { inPerMTok: number; outPerMTok: number } {
    return { inPerMTok: 0, outPerMTok: 0 };
  }
}
export type {
  AnalysisItem,
  AnalysisProvider,
  AnalysisResult,
  ProjectSynthesis,
} from './interfaces/analysis.js';
export { normalizeLayer } from './utils/analysis.js';
