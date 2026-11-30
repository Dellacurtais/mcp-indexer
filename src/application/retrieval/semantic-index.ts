import type { IndexItem, Scope, SemanticReport, VectorKind } from '../../domain/retrieval/profiles.js';
import { digest } from '../../domain/retrieval/utils/text.js';
import { vectorSpace } from '../../domain/retrieval/utils/vector-space.js';
import type { GenerationPort, ModelPort } from '../ports/interfaces/semantic-index.js';

export class SemanticIndex {
  constructor(
    readonly store: GenerationPort,
    readonly models: ModelPort,
  ) {}

  async rebuild(
    scope: Scope,
    items: IndexItem[],
    signal?: AbortSignal,
    progress?: (done: number, total: number) => void,
    revision = this.store.revision(scope),
  ) {
    const profile = this.store.profile(scope);
    const manifest = digest(
      JSON.stringify([
        vectorSpace(profile),
        items.map((i) => [i.key, i.hash, i.entity, i.kind]).sort((a, b) => a[0].localeCompare(b[0])),
      ]),
    );
    const active = this.store.active(scope);
    if (revision !== this.store.revision(scope)) throw Error('A newer index revision is pending');
    if (active?.manifest === manifest) return { id: active.id, embedded: 0, total: items.length };
    const id = this.store.begin(scope, profile, manifest, items.length, revision);
    let embedded = 0;
    try {
      const reusable =
        active && vectorSpace(active.profile) === vectorSpace(profile)
          ? this.store.copyUnchanged(id, active.id, items)
          : new Set<string>();
      const pending = items.filter((item) => !reusable.has(item.key));
      for (let i = 0; i < pending.length; i += 16) {
        signal?.throwIfAborted();
        const batch = pending.slice(i, i + 16);
        const vectors = await this.models.embed(
          profile,
          batch.map((item) => item.text),
          false,
        );
        signal?.throwIfAborted();
        this.store.write(id, batch, vectors, profile.dimensions);
        embedded += batch.length;
        progress?.(embedded + reusable.size, items.length);
      }
      signal?.throwIfAborted();
      this.store.publish(scope, id);
      return { id, embedded, total: items.length };
    } catch (error) {
      this.store.discard(id);
      throw error;
    }
  }

  async query(scope: Scope, text: string, kinds: VectorKind[], limit: number): Promise<SemanticReport> {
    const active = this.store.active(scope);
    if (!active) return { hits: [], error: 'No published semantic generation' };
    if (!active.expected) return { hits: [], generation: active.id };
    try {
      const [vector] = await this.models.embed(active.profile, [text], true);
      if (!vector || vector.length !== active.profile.dimensions)
        throw Error('Query embedding dimensions differ from active index');
      return { hits: this.store.nearest(active.id, vector, kinds, limit), generation: active.id };
    } catch (error) {
      return {
        generation: active.id,
        hits: [],
        error: error instanceof Error ? error.message : String(error),
      };
    }
  }
}
