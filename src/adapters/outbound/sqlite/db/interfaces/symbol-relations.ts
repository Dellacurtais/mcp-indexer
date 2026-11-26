import type { DBSymbol } from '../../../../../domain/code/interfaces/index.js';

export interface SymbolReferenceInput {
  symbol_name: string;
  kind: string;
  line?: number;
  /** Start column of the reference (1-based) — migration 141. */
  col?: number;
  snippet?: string;
}

export interface SymbolHierarchy {
  symbol: DBSymbol | undefined;
  extends_chain: string[];
  implements_list: string[];
  subclasses: DBSymbol[];
  implementors: DBSymbol[];
}

export interface UsageTraceNode {
  file: string;
  line: number | null;
  symbols_in_file: string[];
  callers: unknown[];
}

export interface UsageTraceResult {
  symbol: string;
  defined_in: string | null;
  callers: UsageTraceNode[];
}
