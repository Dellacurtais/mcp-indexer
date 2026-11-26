import { defineTool } from '../../tool.js';
import { withProject } from '../utils/project-tool.js';

export const get_symbol_details = defineTool({
  name: 'get_symbol_details',
  description: 'Get symbol details by ID',
  inputSchema: {
    type: 'object',
    properties: {
      symbol_id: { type: 'number' },
      project_name: {
        type: 'string',
        description:
          'Project that owns the symbol — needed to resolve the id when per-project DBs are split.',
      },
    },
    required: ['symbol_id'],
  },
  handler: (args, { db }) => {
    // Surrogate ids are unique only within a project DB post-split; resolve the
    // owning project when given (central fallback keeps the pre-split behavior).
    const project = args.project_name ? db.getProjectByName(args.project_name as string) : undefined;
    const sym = db.getSymbolById(args.symbol_id as number, project?.id);
    if (!sym)
      throw new Error(
        `Symbol with id ${args.symbol_id} not found. Use search or get_file_skeleton to find valid symbol IDs. Do not retry with the same symbol_id.`,
      );
    const tags = JSON.parse(sym.tags) as string[];
    const refs = db.getSymbolCallers(sym.project_id, sym.name);
    const rels = db.getSymbolRelations(sym.id, sym.project_id);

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
  },
});

export const get_class_members = defineTool({
  name: 'get_class_members',
  description: 'Get members of a class',
  inputSchema: {
    type: 'object',
    properties: { class_name: { type: 'string' }, project_name: { type: 'string' } },
    required: ['class_name', 'project_name'],
  },
  handler: withProject((args, { db }, project) => {
    const members = db.getClassMembers(args.class_name as string, project.id);
    return members.map((m) => `  ${m.kind} ${m.name} — ${m.signature}`).join('\n') || 'No members found.';
  }),
});

export const get_hierarchy = defineTool({
  name: 'get_hierarchy',
  description: 'Get class/interface hierarchy (extends, implements, subclasses)',
  inputSchema: {
    type: 'object',
    properties: {
      project_name: { type: 'string' },
      symbol_name: { type: 'string' },
      force_reread: {
        type: 'boolean',
        description:
          'Bypass the duplicate-result check. Use ONLY when you legitimately believe the underlying data changed since a previous fetch (file edited, index re-built). Default false.',
      },
    },
    required: ['project_name', 'symbol_name'],
  },
  handler: withProject((args, { db }, project) => {
    const hierarchy = db.getSymbolHierarchy(project.id, args.symbol_name as string);
    const lines: string[] = [];
    if (hierarchy.extends_chain.length > 0) lines.push(`Extends: ${hierarchy.extends_chain.join(' → ')}`);
    if (hierarchy.implements_list.length > 0)
      lines.push(`Implements: ${hierarchy.implements_list.join(', ')}`);
    if (hierarchy.subclasses.length > 0) lines.push(`Subclasses: ${hierarchy.subclasses.join(', ')}`);
    if (hierarchy.implementors.length > 0) lines.push(`Implementors: ${hierarchy.implementors.join(', ')}`);
    return lines.join('\n') || 'No hierarchy information found.';
  }),
});

export const find_implementations = defineTool({
  name: 'find_implementations',
  description: 'Find implementations of an interface',
  inputSchema: {
    type: 'object',
    properties: {
      project_name: { type: 'string' },
      interface_name: { type: 'string' },
      force_reread: {
        type: 'boolean',
        description:
          'Bypass the duplicate-result check. Use ONLY when you legitimately believe the underlying data changed since a previous fetch (file edited, index re-built). Default false.',
      },
    },
    required: ['project_name', 'interface_name'],
  },
  handler: withProject((args, { db }, project) => {
    const impls = db.getImplementors(project.id, args.interface_name as string);
    return (
      impls.map((s) => `${s.kind} ${s.name} — ${s.file_path}:${s.line ?? '?'}`).join('\n') ||
      'No implementations found.'
    );
  }),
});
