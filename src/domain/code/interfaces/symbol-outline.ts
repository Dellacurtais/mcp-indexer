/**
 * Shared Markdown renderers for the outline/symbol tools. The MCP payload is
 * plain text the model reads, so dense Markdown beats verbose JSON — no repeated
 * keys, braces, or quotes.
 */

export interface OutlineSymbol {
  name: string;
  kind: string;
  line?: number | null;
  parent?: string | null;
  signature?: string | null;
}
