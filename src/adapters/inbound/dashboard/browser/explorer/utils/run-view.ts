import type { ExploreRunSummary, ExploreStep } from '../../../routes/interfaces/explore.js';
import { node } from '../../utils/dom.js';
import { MILLISECONDS_PER_SECOND } from '../../constants/time.js';
import { COST_FORMAT, RUN_DATE, RUN_STATES, SECONDS_FORMAT, TOKEN_FORMAT } from '../constants/explorer.js';

export function runState(run: ExploreRunSummary): string {
  return RUN_STATES[run.stop_reason] ?? RUN_STATES[run.status] ?? run.stop_reason;
}

function duration(run: ExploreRunSummary): string {
  return run.duration_ms < MILLISECONDS_PER_SECOND
    ? TOKEN_FORMAT.format(run.duration_ms) + ' ms'
    : SECONDS_FORMAT.format(run.duration_ms / MILLISECONDS_PER_SECOND) + ' s';
}

function callCount(run: ExploreRunSummary): string {
  return TOKEN_FORMAT.format(run.tool_calls) + (run.tool_calls === 1 ? ' chamada' : ' chamadas');
}

export function runMetrics(run: ExploreRunSummary): string {
  return [
    callCount(run),
    duration(run),
    COST_FORMAT.format(run.cost_usd),
    TOKEN_FORMAT.format(run.input_tokens) + ' tokens de entrada',
    TOKEN_FORMAT.format(run.output_tokens) + ' de saída',
    TOKEN_FORMAT.format(run.cached_input_tokens) + ' em cache',
  ].join(' · ');
}

export function runButton(run: ExploreRunSummary): HTMLButtonElement {
  const button = node('button', 'result-row explore-run');
  button.dataset.id = String(run.id);
  const title = node('div', 'run-title');
  title.append(
    node('strong', '', run.task),
    node('span', run.status === 'error' ? 'run-state error' : 'run-state', runState(run)),
  );
  const context = node('div', 'run-context');
  const date = new Date(
    run.created_at.includes('T') ? run.created_at : run.created_at.replace(' ', 'T') + 'Z',
  );
  const time = Number.isNaN(date.getTime()) ? run.created_at : RUN_DATE.format(date);
  context.append(
    node('span', '', run.model),
    node('span', '', callCount(run)),
    node('span', '', duration(run)),
    node('span', '', time),
  );
  button.append(title, context);
  return button;
}

export function trailRow(step: ExploreStep, index: number): HTMLElement {
  const row = node('div', 'result-row');
  const details =
    (step.ok ? 'Sucesso' : 'Erro') +
    ' · ' +
    step.ms +
    ' ms · ' +
    TOKEN_FORMAT.format(step.outputBytes) +
    ' B';
  row.append(
    node('span', 'kind', index + 1 + '. ' + step.name),
    ' ',
    node('span', 'muted', details),
    node('div', 'path', JSON.stringify(step.args)),
    node('pre', 'log trail-snippet', step.snippet),
  );
  return row;
}
