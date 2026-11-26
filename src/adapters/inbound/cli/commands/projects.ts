import { createProjectServices } from '../../../../bootstrap/project-services.js';
import { resolveRoot } from '../../../../bootstrap/workspace.js';
import { writeLine, coveragePercent } from './utils/query-output.js';

/** `status [root]` — index coverage for a project (defaults to the current dir). */
export function runStatus(rootArg: string | undefined): void {
  const root = resolveRoot(rootArg ?? process.cwd());
  const status = createProjectServices().projects.status(root);
  if (!status) {
    writeLine(`not indexed: ${root}\n  run:  code-context index "${root}"`);
    return;
  }
  const { project, stats, coverage: cov, cost } = status;
  const langs = Object.entries(stats.languages)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8)
    .map(([l, n]) => `${l}(${n})`)
    .join(' ');
  writeLine(`${project.name}  (${root})`);
  writeLine(`  files: ${stats.file_count}   symbols: ${stats.symbol_count}   lines: ${stats.total_lines}`);
  writeLine(`  langs: ${langs || '(none)'}`);
  writeLine(
    `  vector coverage: files ${coveragePercent(cov.files.embedded, cov.files.total)}%  ` +
      `symbols ${coveragePercent(cov.symbols.embedded, cov.symbols.total)}%  ` +
      `bodies ${coveragePercent(cov.bodies.embedded, cov.bodies.total)}%`,
  );
  writeLine(
    `  summaries awaiting optional enrichment: ${stats.semantic_stale}   last indexed: ${stats.last_indexed ?? 'never'}`,
  );
  if (cost.total_usd > 0) {
    writeLine(
      `  enrich (LLM) cost: $${cost.total_usd.toFixed(4)}` +
        (cost.analysis_usd ? ` (analysis $${cost.analysis_usd.toFixed(4)})` : ''),
    );
  }
}

/** `projects` — list every indexed project. */
export function runProjects(): void {
  const projects = createProjectServices().projects.list();
  if (projects.length === 0) {
    writeLine('No indexed projects.');
    return;
  }
  for (const p of projects) {
    writeLine(`${p.name}`);
    writeLine(`  ${p.root_path}`);
    writeLine(`  ${p.file_count} files, ${p.symbol_count} symbols — indexed: ${p.last_indexed ?? 'never'}`);
  }
}
