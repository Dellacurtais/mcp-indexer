import { PROGRESS_RE } from '../constants/progress.js';
import type { ProgressEvent } from '../../../../domain/indexing/interfaces/progress-event.js';

export function progressLine(text: string): ProgressEvent | undefined {
  const line = text.trim();
  if (!line) return;
  const fields = line.match(PROGRESS_RE)?.groups;
  if (!fields) return { type: 'log', line };
  return {
    type: 'progress',
    phase: fields.phase.toLowerCase().startsWith('embed') ? 'embedding' : 'structural',
    current: fields.cur ? Number(fields.cur) : undefined,
    total: fields.total ? Number(fields.total) : undefined,
  };
}
