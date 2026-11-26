import type { EnrichEvent } from '../../../../../application/ports/interfaces/enrichment.js';
import { log } from '../../../utils/stderr.js';
import { writeLine } from './query-output.js';
export function printEnrichment(e: EnrichEvent): void {
  switch (e.type) {
    case 'unindexed':
      return log(`not indexed: ${e.root}\n  run first:  code-context index "${e.root}"`);
    case 'empty':
      return log('nothing to enrich — all files are fresh (or below --min-lines).');
    case 'unconfigured':
      return log(
        'enrichment provider not configured. Either:\n  • set CODE_CONTEXT_ANALYSIS=bedrock + AWS creds (optional --model / --inference), or\n  • set CODE_CONTEXT_ANALYSIS=copilot after `code-context login copilot`, or\n  • pass --mock to preview the pipeline offline (no AWS, no cost).',
      );
    case 'estimate':
      log(
        `would enrich ${e.targets.length} file(s) with ${e.model} — est. ~${e.cost.toFixed(4)} (rough), ranked by in-degree:`,
      );
      for (const t of e.targets.slice(0, 40)) writeLine(`  ${String(t.indegree).padStart(4)}↑  ${t.path}`);
      if (e.targets.length > 40) writeLine(`  … +${e.targets.length - 40} more`);
      return;
    case 'started':
      return log(`enriching up to ${e.total} file(s) with ${e.model} — budget $${e.budget.toFixed(2)}`);
    case 'budget':
      return log(`budget $${e.budget.toFixed(2)} reached — stopped at ${e.done}/${e.total}.`);
    case 'skipped':
      return log(`  skip ${e.path}: ${e.message}`);
    case 'progress':
      process.stderr.write(`\r  enriched ${e.done}/${e.total}  ($${e.spent.toFixed(4)})            `);
      return;
    case 'completed':
      process.stderr.write('\n');
      return log(`done: ${e.done} file(s) enriched, ~$${e.spent.toFixed(4)} spent.`);
    case 'synthesis':
      return writeLine('\n# Architecture synthesis\n' + e.text);
    case 'synthesis-error':
      return log('synthesis skipped: ' + e.message);
    case 'finished':
      return log('run get_architecture / get_file_skeleton to see the richer output.');
  }
}
