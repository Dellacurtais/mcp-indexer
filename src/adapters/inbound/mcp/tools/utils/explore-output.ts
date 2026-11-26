import type { ExplorationSnapshot } from '../../../../../application/ports/interfaces/exploration.js';
export function renderExploration(job: ExplorationSnapshot, id: string) {
  if (job.status === 'unconfigured') {
    return (
      'agent_explore: no explorer model configured. Pick one in the dashboard ("Sub-agente explorer") ' +
      'or set CODE_CONTEXT_EXPLORER_PROVIDER=copilot|bedrock and CODE_CONTEXT_EXPLORER_MODEL.'
    );
  }
  if (job.status === 'disconnected') {
    return 'agent_explore: Copilot is selected for the explorer but not connected — run `code-context login copilot` (or connect it in the dashboard).';
  }

  if (job.status === 'missing')
    return `agent_explore_result: unknown job "${id}" (it may have expired, or was already retrieved). Start a new agent_explore.`;
  if (job.status === 'running') {
    const secs = job.seconds;
    return (
      `agent_explore job ${job.id} still running (${secs}s, ${job.toolCalls} tool calls so far` +
      `${job.lastTool ? `, last: ${job.lastTool}` : ''}). ` +
      `Call agent_explore_result({ job_id: "${job.id}" }) again to keep waiting for the report.`
    );
  }
  if (job.status === 'error') {
    return `agent_explore job ${job.id} failed: ${job.message}`;
  }

  if (job.status === 'provider-error') return 'agent_explore: ' + job.message;
  const footer = `\n\n---\n_explored with ${job.model} · ${job.toolCalls} tool calls · ~$${job.spentUsd.toFixed(4)} · stop: ${job.stopReason}_`;
  return (job.report ?? '(explorer produced no report)') + footer;
}
