import type {
  EmbeddingCoverage,
  ProjectStatus,
  ProjectSummary,
} from '../../../routes/interfaces/projects.js';

export function projectSummary(project: ProjectSummary): string {
  const counts = formatCounts(project.file_count, project.symbol_count);
  if (!project.last_indexed)
    return counts + (project.file_count ? ' · Estrutura indexada' : ' · Aguardando indexação');
  const updated = new Date(project.last_indexed);
  return (
    counts +
    ' · Atualizado em ' +
    (Number.isNaN(updated.getTime()) ? project.last_indexed : updated.toLocaleDateString('pt-BR'))
  );
}

function formatCounts(files: number, symbols: number): string {
  return (
    files.toLocaleString('pt-BR') +
    (files === 1 ? ' arquivo' : ' arquivos') +
    ' · ' +
    symbols.toLocaleString('pt-BR') +
    (symbols === 1 ? ' símbolo' : ' símbolos')
  );
}

function percent(coverage: EmbeddingCoverage): string {
  return (coverage.total > 0 ? Math.round((coverage.embedded * 100) / coverage.total) : 0) + '%';
}

export function projectCoverage({ stats, coverage, cost }: ProjectStatus): string {
  const vectors =
    ' · Cobertura vetorial de arquivos ' +
    percent(coverage.files) +
    ' e de símbolos ' +
    percent(coverage.symbols);
  return (
    formatCounts(stats.file_count, stats.symbol_count) +
    vectors +
    (cost.total_usd > 0 ? ' · US$ ' + cost.total_usd.toFixed(4) : '')
  );
}
