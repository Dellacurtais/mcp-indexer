export interface GraphExpansionOptions {
  /** Top primary results to expand from. Default 5. */
  seedN?: number;
  /** Max neighbors collected per seed. Default 10. */
  maxNeighborsPerSeed?: number;
  /** Max neighbors returned overall. Default 20. */
  maxResults?: number;
}
