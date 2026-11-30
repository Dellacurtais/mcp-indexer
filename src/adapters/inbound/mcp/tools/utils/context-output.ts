import type { ContextPack } from '../../../../../application/ports/interfaces/code-discovery.js';
const oneLine = (s: unknown, max: number): string =>
  String(s ?? '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);

export function renderContext(query: string, pack: ContextPack) {
  const evidence = pack.docs
    ? '## Documentation\n' +
      pack.docs
        .map((h) => h.uri + ' · ' + h.heading + ' [' + h.id + ']\n' + h.snippet.slice(0, 200))
        .join('\n') +
      '\n'
    : '';
  if (!pack.code) return evidence;

  const results = pack.code;
  if (results.length === 0) {
    return (
      evidence + `No matches for "${query}". Try fewer/broader keywords, or grep_code for an exact string.`
    );
  }

  const hitLines: string[] = [];

  for (const r of results) {
    const d = r.data;
    if (!('file_path' in d)) {
      hitLines.push(
        `${String(d.path)}  — file (${String(d.language)}, ${String(d.line_count)}L)  [${r.score.toFixed(2)}]`,
      );
    } else {
      const sig = d.signature ? `  ${oneLine(d.signature, 120)}` : '';
      hitLines.push(
        `${String(d.file_path)}:${d.line ?? '?'}  — ${String(d.kind)} ${String(d.name)}${sig}  [${r.score.toFixed(2)}]`,
      );
    }
  }

  const skeletons = pack.skeletons.map(({ path: fp, symbols: syms }) => {
    const lines = syms.map(
      (s) =>
        `  ${s.kind} ${s.name}${s.signature ? ': ' + oneLine(s.signature, 100) : ''}  (L${s.line ?? '?'})`,
    );
    return `### ${fp}\n${lines.join('\n') || '  (no symbols)'}`;
  });

  return [
    `# context for: ${query}`,
    '',
    evidence,
    `## ranked hits (${results.length})`,
    ...hitLines,
    '',
    '## top-file skeletons',
    ...skeletons,
  ].join('\n');
}
