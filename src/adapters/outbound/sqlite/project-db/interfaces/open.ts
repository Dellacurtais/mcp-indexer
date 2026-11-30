export interface OpenProjectDbOpts {
  readonly?: boolean;
  /**
   * Disable WAL auto-checkpoint so the pool can checkpoint deterministically
   * (main pool TRUNCATEs on idle/evict; workers only PASSIVE). Default true for
   * writable handles. Ignored for readonly handles.
   */
  manualCheckpoint?: boolean;
}
