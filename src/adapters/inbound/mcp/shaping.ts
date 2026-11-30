import {
  CEILING,
  CORE_ALLOWLIST,
  DEFAULT_ALLOWLIST,
  DEFAULT_BASE,
  EXEC_ALLOWLIST,
  TOOL_BASE,
} from './constants/shaping.js';
import type { ShapeOptions } from './interfaces/shaping.js';
import { capFor, parseToolOutputCapLevel, type ToolOutputCapLevel } from './output/runner/output-caps.js';
import { applySmartReducer } from './output/smart-reducers.js';
import type { McpTool } from './tool.js';
export { CORE_ALLOWLIST, DEFAULT_ALLOWLIST, EXEC_ALLOWLIST } from './constants/shaping.js';
export type { ShapeOptions } from './interfaces/shaping.js';

/**
 * The READ-ONLY surface `serve` advertises. `MCP_TOOLS`: unset/`core` →
 * CORE_ALLOWLIST; `full`/`all` → the whole read-only surface; or a comma list of
 * exact read-only tool names (intersected with the known set; never empty).
 */
export function resolveReadAllowlist(env: NodeJS.ProcessEnv = process.env): readonly string[] {
  const raw = (env.MCP_TOOLS ?? '').trim().toLowerCase();
  if (!raw || raw === 'core') return CORE_ALLOWLIST;
  if (raw === 'full' || raw === 'all') return DEFAULT_ALLOWLIST;
  const known = new Set(DEFAULT_ALLOWLIST);
  const picked = raw
    .split(',')
    .map((s) => s.trim())
    .filter((s) => known.has(s));
  return picked.length ? picked : CORE_ALLOWLIST;
}

/**
 * Is the opt-in exec surface enabled? ONLY via an explicit opt-in — `MCP_EXEC=1`
 * (the dashboard toggle) or naming an exec tool in an `MCP_TOOLS` comma list.
 * `full`/`all` deliberately do NOT enable exec (they mean "full read-only").
 */
export function execEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  const flag = (env.MCP_EXEC ?? '').trim().toLowerCase();
  if (flag === '1' || flag === 'true' || flag === 'yes') return true;
  const raw = (env.MCP_TOOLS ?? '').trim().toLowerCase();
  if (!raw || raw === 'core' || raw === 'full' || raw === 'all') return false;
  const named = new Set(raw.split(',').map((s) => s.trim()));
  return EXEC_ALLOWLIST.some((t) => named.has(t));
}

/**
 * The full advertised set = read-only surface, plus the exec tools when (and
 * only when) explicitly opted in. The union guarantees exec can never replace
 * the read-only tools — it only ever coexists with them.
 */
export function resolveAllowlist(env: NodeJS.ProcessEnv = process.env): readonly string[] {
  const read = resolveReadAllowlist(env);
  return execEnabled(env) ? [...read, ...EXEC_ALLOWLIST] : read;
}

export function resolveCapLevel(explicit?: ToolOutputCapLevel): ToolOutputCapLevel {
  return explicit ?? parseToolOutputCapLevel(process.env.MCP_OUTPUT_CAP_LEVEL) ?? 'economic';
}

export function shapeRegistry(registry: Map<string, McpTool>, opts: ShapeOptions = {}): Map<string, McpTool> {
  const level = resolveCapLevel(opts.level);
  const allow = new Set(opts.allowlist ?? resolveAllowlist());
  const out = new Map<string, McpTool>();
  for (const [name, tool] of registry) {
    if (!allow.has(name)) continue;
    out.set(name, wrap(tool, level, opts.projectName));
  }
  return out;
}

function wrap(tool: McpTool, level: ToolOutputCapLevel, projectName?: string): McpTool {
  const wantsProject = !!tool.inputSchema?.properties && 'project_name' in tool.inputSchema.properties;

  // Uncapped tools (e.g. `explore`) keep project_name injection but skip the
  // smart reducer + byte cap — their full payload IS the point.
  if (tool.uncapped) {
    return {
      ...tool,
      handler: async (rawArgs, ctx, authCtx) => {
        let args = rawArgs;
        if (projectName && wantsProject && (args.project_name == null || args.project_name === '')) {
          args = { ...args, project_name: projectName };
        }
        const produced = await tool.handler(args, ctx, authCtx);
        return typeof produced === 'string' ? produced : String(produced);
      },
    };
  }

  const base = TOOL_BASE[tool.name] ?? DEFAULT_BASE;
  const cap = capFor(level, base, CEILING);
  return {
    ...tool,
    handler: async (rawArgs, ctx, authCtx) => {
      let args = rawArgs;
      if (projectName && wantsProject && (args.project_name == null || args.project_name === '')) {
        args = { ...args, project_name: projectName };
      }
      const produced = await tool.handler(args, ctx, authCtx);
      const text = typeof produced === 'string' ? produced : String(produced);
      const query =
        typeof args.query === 'string'
          ? args.query
          : typeof args.pattern === 'string'
            ? args.pattern
            : undefined;
      const reduced = applySmartReducer(tool.name, text, cap, { query });
      if (reduced.length <= cap) return reduced;
      // Byte-slice fail-safe — but NEVER on a structured (JSON) payload: many tools
      // return a JSON document in format="json" mode, and a mid-object cut would
      // hand the client unparseable JSON. The smart reducer already shrinks arrays;
      // an over-cap single JSON object is returned whole rather than corrupted.
      const looksJson = /^\s*[[{]/.test(reduced);
      if (looksJson) return reduced;
      return reduced.slice(0, cap) + `\n…[truncated to ${cap} chars]`;
    },
  };
}
