import { parse } from 'dotenv';
import { ENV_ENTRY, ENV_QUOTES } from '../constants/dotenv.js';

function encodeValue(value: string): string {
  if (!/[#\r\n]/.test(value) && parse('v=' + value).v === value) return value;
  for (const delimiter of ENV_QUOTES) {
    const quoted = delimiter + value + delimiter;
    if (!value.includes(delimiter) && parse('v=' + quoted).v === value) return quoted;
  }
  throw new Error('Cannot encode this setting as a dotenv value.');
}

/** Patch assignments while retaining comments, unused keys, multiline values and line endings. */
export function editDotenv(text: string, changes: Record<string, string>): string {
  const seen = new Set<string>();
  const eol = text.includes('\r\n') ? '\r\n' : '\n';
  let output = text.replace(
    ENV_ENTRY,
    (line, prefix: string, key: string, _value: string, comment: string, end: string) => {
      if (!Object.hasOwn(changes, key)) return line;
      seen.add(key);
      if (!changes[key]) return '';
      return (
        prefix +
        key +
        '=' +
        encodeValue(changes[key]) +
        (comment.trim() ? ' ' + comment.trimStart() : '') +
        end
      );
    },
  );
  for (const [key, value] of Object.entries(changes)) {
    if (!value || seen.has(key)) continue;
    if (output && !output.endsWith('\n')) output += eol;
    output += key + '=' + encodeValue(value) + eol;
  }
  return output;
}
