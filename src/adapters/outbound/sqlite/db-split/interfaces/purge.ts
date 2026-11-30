export interface PurgeResult {
  purged: number;
  perTable: Record<string, number>;
}
