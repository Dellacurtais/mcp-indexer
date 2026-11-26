export interface AttachTarget {
  projectId: number;
  dbPath: string;
  /** Generated identifier, e.g. `p123`. Must be a safe SQL identifier. */
  alias: string;
}
