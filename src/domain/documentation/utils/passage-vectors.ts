import type { IndexItem } from '../../retrieval/interfaces/types.js';
import { digest } from '../../retrieval/utils/text.js';
import type { Passage } from '../interfaces/model.js';
import { documentationText } from './embedding-text.js';

/** Index the surrounding section and its individual explanations under the same citable passage. */
export function passageVectors(passages: Passage[]): IndexItem[] {
  const introductions = new Map<string, string>();
  return passages.flatMap((p) => {
    const document = JSON.stringify([p.source_id, p.uri, p.page]);
    const intro = introductions.get(document) ?? '';
    if (!introductions.has(document)) introductions.set(document, documentationText(p).slice(0, 400));
    const texts = [documentationText(p, intro)];
    if (p.content.length > 380) {
      const blocks = p.content
        .split(/\n\s*\n|\n(?=\s*(?:[-*]|\d+\.))|(?<=[.!?])\s+(?=[A-ZÀ-Þ])/u)
        .filter((s) => s.trim().length > 70);
      for (const block of blocks.slice(0, 6)) texts.push(documentationText({ ...p, content: block }));
    }
    return [...new Set(texts)].map((text, i) => ({
      key: i ? p.id + ':' + i : p.id,
      entity: p.id + '@' + p.hash,
      kind: 'passage',
      text,
      hash: digest(text),
    }));
  });
}
