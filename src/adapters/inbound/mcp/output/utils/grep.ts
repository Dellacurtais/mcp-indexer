import { GREP_PATH_RE, PER_FILE_CAP, RUN_COMMAND_SUB_HEADS } from '../constants/grep.js';
import type { ParsedRunCommand, ReducerInput, ReducerOutput } from '../interfaces/smart-reducers.js';
export { GREP_PATH_RE, PER_FILE_CAP, RUN_COMMAND_SUB_HEADS } from '../constants/grep.js';

export function reduceGrep({ content, cap }: ReducerInput): ReducerOutput {
  if (content.length <= cap) return { content, applied: false };
  const lines = content.split('\n');
  const perFile = new Map<string, number>();
  const out: string[] = [];
  let totalElided = 0;
  for (const line of lines) {
    const m = GREP_PATH_RE.exec(line);
    if (!m) {
      out.push(line);
      continue;
    }
    const file = m[1];
    const count = (perFile.get(file) ?? 0) + 1;
    perFile.set(file, count);
    if (count <= PER_FILE_CAP) {
      out.push(line);
    } else {
      totalElided++;
    }
  }
  if (totalElided === 0) return { content, applied: false };
  const reduced =
    out.join('\n') +
    `\n[smart-reducer: grep — kept top ${PER_FILE_CAP} match(es) per file; elided ${totalElided} additional match(es)]\n`;
  return { content: reduced, applied: true };
}

export function parseRunCommand(content: string): ParsedRunCommand | null {
  const lines = content.split('\n');
  if (lines.length < 2) return null;
  if (!lines[0].startsWith('$ ')) return null;
  const exitMatch = /^exit code: (-?\d+|killed)( \(timed out\))?$/.exec(lines[1]);
  if (!exitMatch) return null;

  const command = lines[0].slice(2);
  const exitCode = exitMatch[1] === 'killed' ? null : Number(exitMatch[1]);
  const timedOut = !!exitMatch[2];

  let stdout = '';
  let stderr = '';
  for (let i = 2; i < lines.length; i++) {
    if (lines[i] === '--- stdout ---') {
      let end = lines.length;
      for (let j = i + 1; j < lines.length; j++) {
        if (lines[j] === '--- stderr ---') {
          end = j;
          break;
        }
      }
      stdout = lines.slice(i + 1, end).join('\n');
      i = end - 1;
    } else if (lines[i] === '--- stderr ---') {
      stderr = lines.slice(i + 1).join('\n');
      break;
    }
  }

  const parts = command.trim().split(/\s+/);
  const head = parts[0] ?? '';
  let sub: string | null = null;
  if (RUN_COMMAND_SUB_HEADS.has(head)) {
    sub = parts.slice(1).find((p) => !p.startsWith('-')) ?? null;
  }

  return { command, head, sub, exitCode, timedOut, stdout, stderr };
}
