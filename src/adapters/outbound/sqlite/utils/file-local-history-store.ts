import { createHash } from 'node:crypto';

export function hashContent(content: string): string {
  // Normaliza CRLF/CR → LF (CRLF↔LF não gera revisão fantasma). Blob guarda bytes originais.
  return createHash('md5').update(content.replace(/\r\n/g, '\n').replace(/\r/g, '\n')).digest('hex');
}
