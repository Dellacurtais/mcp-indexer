import { digest } from '../retrieval/utils/text.js';
import type { Page, Passage, Source } from './interfaces/model.js';
import { blocks } from './utils/section-chunker.js';

export class SectionChunker {
  split(source: Source, pages: Page[]): Passage[] {
    const result: Passage[] = [];
    const duplicates = new Map<string, number>();
    for (const page of pages) {
      const headings: string[] = [];
      let lines: string[] = [],
        fence = '',
        anchor = '';
      const emit = (content: string) => {
        const heading = headings.filter(Boolean).join(' › ') || page.title;
        const hash = digest([page.title, heading, content].join('\n'));
        const identity = [source.id, page.uri, page.page ?? '', anchor].join('|');
        const occurrence = duplicates.get(identity) ?? 0;
        duplicates.set(identity, occurrence + 1);
        result.push({
          id: digest(identity + '|' + occurrence),
          source_id: source.id,
          collection_id: source.collection_id,
          uri: page.uri,
          title: page.title,
          heading,
          anchor,
          page: page.page ?? null,
          ordinal: result.length,
          content,
          hash,
        });
      };
      const flush = () => {
        let chunk = '';
        for (const block of blocks(lines.join('\n').trim())) {
          if (chunk && chunk.length + block.length > 1500) {
            emit(chunk);
            chunk = '';
          }
          if (block.length > 2200 && !/^\s*(`{3,}|~{3,})/.test(block)) {
            for (let i = 0; i < block.length; i += 1400) emit(block.slice(i, i + 1500));
          } else chunk += (chunk ? '\n\n' : '') + block;
        }
        if (chunk.trim()) emit(chunk);
        lines = [];
      };
      for (const line of page.markdown.replace(/\r\n?/g, '\n').split('\n')) {
        const mark = /^\s*(`{3,}|~{3,})/.exec(line)?.[1];
        if (mark) {
          if (!fence) fence = mark;
          else if (mark[0] === fence[0] && mark.length >= fence.length) fence = '';
          lines.push(line);
          continue;
        }
        const h = !fence && /^(#{1,6})\s+(.+?)\s*$/.exec(line);
        if (!h) {
          lines.push(line);
          continue;
        }
        flush();
        const label = h[2]
          .replace(/\s*\{#([^}]+)\}\s*$/, '')
          .replace(/\s+#+$/, '')
          .trim();
        headings.length = h[1].length;
        headings[h[1].length - 1] = label;
        anchor =
          /\{#([^}]+)\}\s*$/.exec(h[2])?.[1] ??
          label
            .toLowerCase()
            .replace(/[^\p{L}\p{N}\s_-]/gu, '')
            .replace(/\s+/g, '-');
      }
      flush();
    }
    return result;
  }
}
