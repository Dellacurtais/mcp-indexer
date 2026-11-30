import type { Passage } from '../interfaces/model.js';
/** Link labels describe a passage. Long link destinations otherwise consume the model's token window. */
export function documentationText(
  p: Pick<Passage, 'title' | 'heading' | 'content'>,
  introduction = '',
): string {
  const prose = p.content.replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/(?:^|\n)\s*\|[-| :]+\|/g, '');
  return [p.title, p.heading, introduction, prose].filter(Boolean).join('\n');
}
