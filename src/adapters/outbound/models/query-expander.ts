import type { QueryExpander } from '../../../application/ports/interfaces/code-corpus.js';
/** One explicitly configured chat-completions call per natural-language query. */
export class HypotheticalCode implements QueryExpander {
  constructor(
    private readonly endpoint: string,
    private readonly model: string,
  ) {}
  async expand(query: string): Promise<string | undefined> {
    const token = process.env.RAG_HYDE_API_KEY;
    const response = await fetch(this.endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
      body: JSON.stringify({
        model: this.model,
        max_tokens: 128,
        messages: [
          {
            role: 'system',
            content:
              'Write one short hypothetical code fragment that would answer this code-search question.',
          },
          { role: 'user', content: query },
        ],
      }),
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) throw Error('Query expansion returned HTTP ' + response.status);
    const json = (await response.json()) as { choices?: { message?: { content?: string } }[] };
    return json.choices?.[0]?.message?.content?.trim().slice(0, 1000);
  }
}
