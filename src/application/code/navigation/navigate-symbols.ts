import type { SymbolCatalog } from '../../ports/interfaces/code-navigation.js';
import type { Project } from '../../../domain/code/interfaces/index.js';
import type {
  NavigateSymbolsActions,
  SymbolDetailsInput,
  ClassMembersInput,
  SymbolHierarchyInput,
  ImplementationsInput,
} from '../../ports/interfaces/navigate-symbols.js';
export class NavigateSymbols implements NavigateSymbolsActions {
  constructor(private readonly catalog: SymbolCatalog) {}
  details(input: SymbolDetailsInput) {
    // Surrogate ids are unique only within a project DB post-split; resolve the
    // owning project when given (central fallback keeps the pre-split behavior).
    const project = input.projectName ? this.catalog.getProjectByName(input.projectName) : undefined;
    const sym = this.catalog.getSymbolById(input.symbolId, project?.id);
    if (!sym)
      throw new Error(
        `Symbol with id ${input.symbolId} not found. Use search or get_file_skeleton to find valid symbol IDs. Do not retry with the same symbol_id.`,
      );
    const tags = JSON.parse(sym.tags) as string[];
    const refs = this.catalog.getSymbolCallers(sym.project_id, sym.name);
    const rels = this.catalog.getSymbolRelations(sym.id, sym.project_id);

    const sections = [
      `# ${sym.kind} \`${sym.name}\``,
      `Signature: \`${sym.signature}\``,
      `File: ${sym.file_path}:${sym.line ?? '?'}`,
      sym.parent ? `Parent: ${sym.parent}` : '',
      sym.comment ? `\n## Description\n${sym.comment}` : '',
      tags.length > 0 ? `Tags: ${tags.join(', ')}` : '',
    ].filter(Boolean);

    if (rels.length > 0) {
      sections.push(
        '',
        '## Relations',
        rels.map((r) => `- ${r.relation_type}: ${r.related_symbol_name}`).join('\n'),
      );
    }
    if (refs.length > 0) {
      sections.push(
        '',
        '## Referenced by',
        refs
          .map((r) => `- ${r.referencing_file_path}:${r.line ?? '?'}${r.context ? ` — ${r.context}` : ''}`)
          .join('\n'),
      );
    }
    return sections.join('\n');
  }

  members(project: Project, input: ClassMembersInput) {
    const members = this.catalog.getClassMembers(input.className, project.id);
    return members.map((m) => `  ${m.kind} ${m.name} — ${m.signature}`).join('\n') || 'No members found.';
  }

  hierarchy(project: Project, input: SymbolHierarchyInput) {
    const hierarchy = this.catalog.getSymbolHierarchy(project.id, input.symbolName);
    const lines: string[] = [];
    if (hierarchy.extends_chain.length > 0) lines.push(`Extends: ${hierarchy.extends_chain.join(' → ')}`);
    if (hierarchy.implements_list.length > 0)
      lines.push(`Implements: ${hierarchy.implements_list.join(', ')}`);
    if (hierarchy.subclasses.length > 0) lines.push(`Subclasses: ${hierarchy.subclasses.join(', ')}`);
    if (hierarchy.implementors.length > 0) lines.push(`Implementors: ${hierarchy.implementors.join(', ')}`);
    return lines.join('\n') || 'No hierarchy information found.';
  }

  implementations(project: Project, input: ImplementationsInput) {
    const impls = this.catalog.getImplementors(project.id, input.interfaceName);
    return (
      impls.map((s) => `${s.kind} ${s.name} — ${s.file_path}:${s.line ?? '?'}`).join('\n') ||
      'No implementations found.'
    );
  }
}
