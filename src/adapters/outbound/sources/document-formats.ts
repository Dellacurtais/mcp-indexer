import { load } from 'cheerio';
import type { Page } from '../../../domain/documentation/interfaces/model.js';
export function htmlDocument(html: string, uri: string, fallback: string) {
  const $ = load(html);
  const links = $('a[href]')
    .map((_, a) => $(a).attr('href'))
    .get();
  const title = $('title').first().text().trim() || $('h1').first().text().trim() || fallback;
  const noindex = $('meta[name="robots"]')
    .toArray()
    .some((n) => /noindex/i.test($(n).attr('content') ?? ''));
  $('script,style,noscript,nav,footer,aside,[aria-hidden="true"]').remove();
  const root = $('main,article,[role="main"]').first();
  const body = root.length ? root : $('body');
  body.find('pre').each((_, el) => {
    const item = $(el);
    const lang =
      item
        .find('code')
        .attr('class')
        ?.match(/language-([\w-]+)/)?.[1] ?? '';
    item.replaceWith($('<span>').text('\n\n```' + lang + '\n' + item.text().trimEnd() + '\n```\n\n'));
  });
  body.find('h1,h2,h3,h4,h5,h6').each((_, el) => {
    const item = $(el);
    item.replaceWith(
      $('<span>').text(
        '\n\n' +
          '#'.repeat(Number(el.tagName[1])) +
          ' ' +
          item.text().trim() +
          (item.attr('id') ? ' {#' + item.attr('id') + '}' : '') +
          '\n\n',
      ),
    );
  });
  body.find('br').replaceWith('\n');
  body.find('p,li,tr,section,div,dt,dd').append('\n\n');
  body.find('td,th').append(' | ');
  return { page: { uri, title, markdown: body.text().trim() }, links, noindex };
}

export async function parseDocument(
  bytes: Uint8Array,
  uri: string,
  filename: string,
  mime = '',
): Promise<Page[]> {
  if (/\.pdf$/i.test(filename) || /application\/pdf/i.test(mime)) {
    const { getDocumentProxy, extractText } = await import('unpdf');
    const pdf = await getDocumentProxy(Uint8Array.from(bytes));
    try {
      const { text } = await extractText(pdf, { mergePages: false });
      return text.map((value, i) => ({ uri, title: filename, page: i + 1, markdown: value }));
    } finally {
      await pdf.destroy();
    }
  }
  const text = new TextDecoder().decode(bytes);
  if (/\.html?$/i.test(filename) || mime.includes('html')) return [htmlDocument(text, uri, filename).page];
  const title = /^#\s+(.+)$/m.exec(text)?.[1]?.trim() || filename;
  return [{ uri, title, markdown: text }];
}
