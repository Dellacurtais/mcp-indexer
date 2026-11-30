import type { DocHit } from '../interfaces/model.js';
/** Give corroborating sections from the same document a small document-level vote. */
export function rankSections(ids: string[], hits: Map<string, DocHit>): string[] {
  const documents = new Map<string, number[]>();
  for (let i = 0; i < ids.length; i++) {
    const uri = hits.get(ids[i])?.uri;
    if (uri) {
      const evidence = documents.get(uri) ?? [];
      if (evidence.length < 3) evidence.push(1 / (4 + i));
      documents.set(uri, evidence);
    }
  }
  return ids
    .map((id, i) => ({
      id,
      score: 1 / (4 + i) + 0.4 * (documents.get(hits.get(id)!.uri) ?? []).reduce((a, b) => a + b, 0),
    }))
    .sort((a, b) => b.score - a.score)
    .map((x) => x.id);
}
