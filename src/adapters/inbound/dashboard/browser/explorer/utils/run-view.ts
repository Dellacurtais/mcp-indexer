import type { ExploreRunSummary, ExploreStep } from '../../../routes/interfaces/explore.js';
import { node } from '../../utils/dom.js';
import { MILLISECONDS_PER_SECOND } from '../../constants/time.js';
import { TOKEN_FORMAT } from '../constants/explorer.js';

export function runMetrics(run: ExploreRunSummary): string {
  const duration =
    run.duration_ms < MILLISECONDS_PER_SECOND
      ? run.duration_ms + 'ms'
      : (run.duration_ms / MILLISECONDS_PER_SECOND).toFixed(1) + 's';
  const tokens =
    'in ' +
    TOKEN_FORMAT.format(run.input_tokens) +
    ' / out ' +
    TOKEN_FORMAT.format(run.output_tokens) +
    ' / cache ' +
    TOKEN_FORMAT.format(run.cached_input_tokens) +
    ' tok';
  return [run.tool_calls + ' tools', tokens, '$' + run.cost_usd.toFixed(4), duration, run.created_at].join(
    ' · ',
  );
}

export function runButton(run: ExploreRunSummary): HTMLButtonElement {
  const button = node('button', 'result-row explore-run');
  button.dataset.id = String(run.id);
  const title = node('div');
  title.append(
    node('strong', '', run.task),
    ' ',
    run.status === 'error' ? node('span', 'error', 'erro') : node('span', 'score', run.stop_reason),
  );
  button.append(title, node('div', 'muted', run.model + ' · ' + runMetrics(run)));
  return button;
}

export function trailRow(step: ExploreStep, index: number): HTMLElement {
  const row = node('div', 'result-row');
  const details =
    (step.ok ? 'ok' : 'erro') + ' · ' + step.ms + 'ms · ' + TOKEN_FORMAT.format(step.outputBytes) + 'B';
  row.append(
    node('span', 'kind', index + 1 + '. ' + step.name),
    ' ',
    node('span', 'muted', details),
    node('div', 'path', JSON.stringify(step.args)),
    node('pre', 'log trail-snippet', step.snippet),
  );
  return row;
}
