export interface CopyResult {
  /** Rows copied per table (only tables that existed in both DBs). */
  perTable: Record<string, number>;
  total: number;
}
