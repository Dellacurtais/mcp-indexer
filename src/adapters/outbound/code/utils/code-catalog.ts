import type { DBFile, DBSymbol } from '../../../../domain/code/interfaces/index.js';
import {
  BODY_WINDOW_LENGTH,
  BODY_WINDOW_STRIDE,
  FALLBACK_SYMBOL_LINES,
  FILE_COMMENT_LIMIT,
  MAX_BODY_WINDOWS,
} from '../constants/body-windows.js';

export function words(value: string): string {
  return value.replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/[_/.-]+/g, ' ');
}

export function windows(body: string): string[] {
  if (body.length <= BODY_WINDOW_LENGTH) return [body];
  const count = Math.min(MAX_BODY_WINDOWS, Math.ceil(body.length / BODY_WINDOW_STRIDE));
  return Array.from({ length: count }, (_, i) => {
    const start = Math.round((i * (body.length - BODY_WINDOW_LENGTH)) / (count - 1));
    return body.slice(start, start + BODY_WINDOW_LENGTH);
  });
}

export function symbolWindows(symbol: DBSymbol, lines: string[]): string[] {
  const start = Math.max(0, (symbol.line ?? 1) - 1);
  const end = symbol.end_line ?? Math.min(lines.length, start + FALLBACK_SYMBOL_LINES);
  return windows(lines.slice(start, end).join('\n'));
}

export function symbolLabel(symbol: DBSymbol, file: DBFile, body: string): string {
  const comment = body
    .match(/^\s*\/\*\*?([\s\S]+?)\*\//)?.[1]
    ?.replace(/\n\s*\*\s?/g, ' ')
    .trim()
    .slice(0, FILE_COMMENT_LIMIT);
  return [
    symbol.name,
    words(symbol.name),
    symbol.kind,
    symbol.signature,
    symbol.comment,
    words(file.path),
    file.summary,
    comment,
  ]
    .filter(Boolean)
    .join('\n');
}
