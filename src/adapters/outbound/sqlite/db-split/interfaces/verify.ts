export interface VerifyResult {
  ok: boolean;
  /** Human-readable reason when ok=false. */
  reason?: string;
  /** Per-table { project, central } counts for diagnostics. */
  counts: Record<string, { proj: number; central: number }>;
}
