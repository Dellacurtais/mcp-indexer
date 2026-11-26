/**
 * Resolve which provider+model the explorer sub-agent uses. The dashboard writes
 * these to the env-file; `serve` reads them at process start. Falls back to the
 * enrich backend so configuring only enrich gives a working explorer for free.
 */
export interface ExplorerTarget {
  kind: string; // 'copilot' | 'bedrock'
  model?: string;
  inference?: boolean;
}
