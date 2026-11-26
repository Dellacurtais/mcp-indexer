import type {
  EmbeddingCoverage,
  ProjectStatus,
  ProjectSummary,
} from '../../../routes/interfaces/projects.js';

export function projectSummary(project: ProjectSummary): string {
  const indexed = project.last_indexed
    ? 'indexado ' + project.last_indexed
    : project.file_count
      ? 'estrutura indexada'
      : 'não indexado';
  return [project.file_count + ' arquivos', project.symbol_count + ' símbolos', indexed].join(' · ');
}

function percent(coverage: EmbeddingCoverage): string {
  return (coverage.total > 0 ? Math.round((coverage.embedded * 100) / coverage.total) : 0) + '%';
}

export function projectCoverage({ stats, coverage, cost }: ProjectStatus): string {
  const counts = stats.file_count + ' arquivos · ' + stats.symbol_count + ' símbolos';
  const vectors = ' · vetores: arq ' + percent(coverage.files) + ' / simb ' + percent(coverage.symbols);
  return counts + vectors + (cost.total_usd > 0 ? ' · $' + cost.total_usd.toFixed(4) + ' gasto' : '');
}
