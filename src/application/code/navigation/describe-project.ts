import type { ProjectCatalog, FileCatalog } from '../../ports/interfaces/code-navigation.js';
import type { Project } from '../../../domain/code/interfaces/index.js';
import type {
  DescribeProjectActions,
  ProjectOverviewOptions,
  ProjectMapOptions,
} from '../../ports/interfaces/describe-project.js';
import { renderArchitecture, classifyLayer } from '../../../domain/code/utils/architecture.js';
import { buildRepoMap } from '../utils/repo-map.js';
import { truncateToTokens } from '../../../domain/code/utils/truncate-to-tokens.js';
export class DescribeProject implements DescribeProjectActions {
  constructor(private readonly catalog: ProjectCatalog & FileCatalog) {}
  list() {
    const projects = this.catalog.listProjects();
    return (
      projects
        .map(
          (p) =>
            `${p.name} (${p.root_path}) — ${p.file_count} files, last indexed: ${p.last_indexed ?? 'never'}`,
        )
        .join('\n') || 'No projects registered.'
    );
  }

  stats(project: Project) {
    const s = this.catalog.getStats(project.id);
    const langs = Object.entries(s.languages)
      .sort((a, b) => b[1] - a[1])
      .map(([l, c]) => `${l}(${c})`)
      .join(' ');
    return [
      `# ${project.name}`,
      `files: ${s.file_count} · symbols: ${s.symbol_count} · lines: ${s.total_lines}`,
      langs ? `langs: ${langs}` : '',
    ]
      .filter(Boolean)
      .join('\n');
  }

  overview(project: Project, input: ProjectOverviewOptions) {
    const stats = this.catalog.getStats(project.id);
    const concepts = this.catalog.listConcepts(project.id);
    const files = this.catalog.listFiles(project.id);
    // Layers from the same heuristic get_architecture/get_project_pulse use, so all
    // three orientation tools agree (the stored files.layer column is mostly
    // 'unknown' until the optional enrichment pass runs).
    const layerCount = new Map<string, number>();
    for (const f of files) {
      const l = classifyLayer(f.path, f.layer);
      if (l !== 'unknown') layerCount.set(l, (layerCount.get(l) ?? 0) + 1);
    }
    const layerEntries = [...layerCount.entries()].sort((a, b) => b[1] - a[1]);
    const compact = input.compact === true;

    if (compact) {
      const maxFiles = input.maxFiles ?? 50;
      const langs = Object.entries(stats.languages)
        .sort((a, b) => b[1] - a[1])
        .map(([l, c]) => `${l}(${c})`)
        .join(' ');
      const layers = layerEntries.map(([l, c]) => `${l}(${c})`).join(' ');
      const conc = concepts
        .slice(0, 8)
        .map((c) => c.concept)
        .join(', ');
      const shownFiles = files.slice(0, maxFiles);
      const fileTrunc =
        files.length > maxFiles
          ? `\n  ... [${files.length - maxFiles} more files omitted — use max_files to expand]`
          : '';
      const out = `${project.name} | ${stats.file_count}f ${stats.symbol_count}s ${stats.total_lines}L\nlangs: ${langs}\nlayers: ${layers}\nconcepts: ${conc}\nfiles:\n${shownFiles.map((f) => `  ${f.path} (${f.language},${f.line_count}L)`).join('\n')}${fileTrunc}`;
      return truncateToTokens(out, input.maxTokens);
    }

    const sections = [
      `# ${project.name}`,
      `Path: ${project.root_path}`,
      `Files: ${stats.file_count} | Symbols: ${stats.symbol_count} | Lines: ${stats.total_lines.toLocaleString('en-US')} | Runs: ${stats.run_count}`,
      `Last Indexed: ${stats.last_indexed ?? 'Never'}`,
      '',
      '## Languages',
      Object.entries(stats.languages)
        .sort((a, b) => b[1] - a[1])
        .map(([l, c]) => `- ${l}: ${c} files`)
        .join('\n'),
    ];

    if (layerEntries.length > 0) {
      sections.push(
        '',
        '## Architecture Layers (heuristic)',
        layerEntries.map(([l, c]) => `- ${l}: ${c} files`).join('\n'),
      );
    }
    if (concepts.length > 0) {
      sections.push(
        '',
        '## Key Concepts',
        concepts.map((c) => `- ${c.concept} (${c.count} files)`).join('\n'),
      );
    }
    const maxFiles = input.maxFiles ?? 80;
    const fileList =
      files
        .slice(0, maxFiles)
        .map((f) => `- ${f.path} (${f.language}, ${f.line_count} lines)`)
        .join('\n') +
      (files.length > maxFiles
        ? `\n  ... +${files.length - maxFiles} more — use compact=true or max_files`
        : '');
    sections.push('', `## Files (${files.length})`, fileList);
    return truncateToTokens(sections.join('\n'), input.maxTokens);
  }

  pulse(project: Project) {
    const stats = this.catalog.getStats(project.id);
    const files = this.catalog.listFiles(project.id);
    const conceptCount = new Map<string, number>();
    const layerCount = new Map<string, number>();
    const entryPoints: string[] = [];
    for (const f of files) {
      if (f.is_entry_point) entryPoints.push(f.path);
      const layer = classifyLayer(f.path, f.layer);
      if (layer !== 'unknown') layerCount.set(layer, (layerCount.get(layer) ?? 0) + 1);
      try {
        const cs = JSON.parse(f.concepts || '[]') as string[];
        for (const c of cs) conceptCount.set(c, (conceptCount.get(c) ?? 0) + 1);
      } catch {
        /* ignore */
      }
    }
    const topConcepts = [...conceptCount.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([c]) => c);
    const langs = Object.entries(stats.languages)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4)
      .map(([l, n]) => `${l}(${n})`)
      .join(' ');
    const layers = [...layerCount.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([l, c]) => `${l}(${c})`)
      .join(' ');
    const snaps = this.catalog.listSnapshots(project.id);
    const costs = this.catalog.getCostSummary(project.id);
    const avgCost = stats.file_count > 0 ? costs.total_cost_usd / stats.file_count : 0;
    const cov = this.catalog.getEmbeddingCoverage(project.id);
    const filePct = cov.files_total > 0 ? Math.round((cov.files_embedded / cov.files_total) * 100) : 0;
    const symPct = cov.symbols_total > 0 ? Math.round((cov.symbols_embedded / cov.symbols_total) * 100) : 0;
    const bodyPct =
      cov.symbol_bodies_total > 0
        ? Math.round((cov.symbol_bodies_embedded / cov.symbol_bodies_total) * 100)
        : 0;

    const fmt = (n: number): string => n.toLocaleString('en-US');
    const covLine =
      cov.files_total > 0
        ? `Vector coverage: files ${filePct}% · symbols ${symPct}% · bodies ${bodyPct}%`
        : 'Vector coverage: none (FTS only)';
    const costLine =
      costs.total_cost_usd > 0
        ? `Cost: $${costs.total_cost_usd.toFixed(4)} (llm $${costs.llm_analysis_cost_usd.toFixed(4)} + emb $${costs.embedding_cost_usd.toFixed(4)}) · avg/file $${avgCost.toFixed(5)}`
        : '';
    const body = [
      langs ? `Languages: ${langs}` : '',
      layers ? `Layers: ${layers}` : '',
      topConcepts.length ? `Concepts: ${topConcepts.join(', ')}` : '',
      entryPoints.length ? `Entry points: ${entryPoints.slice(0, 5).join(', ')}` : '',
      snaps.length ? `Snapshots: ${snaps.length}` : '',
      covLine,
      costLine,
    ].filter(Boolean);
    return [
      `# ${project.name}`,
      `${fmt(stats.file_count)} files · ${fmt(stats.symbol_count)} symbols · ${fmt(stats.total_lines)} lines · indexed ${stats.last_indexed ?? 'never'}`,
      '',
      ...body,
    ].join('\n');
  }

  architecture(project: Project) {
    return renderArchitecture({
      projectName: project.name,
      summary: project.summary,
      files: this.catalog.listFiles(project.id),
      hubs: this.catalog.getTopHubs(project.id, 12),
      cycles: this.catalog.getCircularDeps(project.id),
    });
  }

  map(project: Project, input: ProjectMapOptions) {
    const maxTokens = input.maxTokens ?? 2000;
    return buildRepoMap(this.catalog, project.id, maxTokens);
  }
}
