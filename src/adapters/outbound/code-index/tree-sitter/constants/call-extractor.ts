/** Call/instantiation node types per language family. */
export const CALL_NODES: Record<string, string[]> = {
  typescript: ['call_expression', 'new_expression'],
  tsx: ['call_expression', 'new_expression'],
  javascript: ['call_expression', 'new_expression'],
  python: ['call'],
  go: ['call_expression'],
  rust: ['call_expression', 'macro_invocation'],
  java: ['method_invocation', 'object_creation_expression'],
  csharp: ['invocation_expression', 'object_creation_expression'],
  kotlin: ['call_expression'],
  ruby: ['call', 'method_call'],
  cpp: ['call_expression'],
  c: ['call_expression'],
  php: [
    'function_call_expression',
    'member_call_expression',
    'scoped_call_expression',
    'object_creation_expression',
  ],
  swift: ['call_expression'],
};

/** Identifier-ish leaf node types whose `.text` is a usable name. */
export const ID_TYPES = new Set([
  'identifier',
  'type_identifier',
  'field_identifier',
  'property_identifier',
  'simple_identifier',
  'name',
  'constant',
]);

export const DEFAULT_MAX_CALLS = Number(process.env.MCP_INDEX_MAX_CALLS_PER_FILE ?? 400);
