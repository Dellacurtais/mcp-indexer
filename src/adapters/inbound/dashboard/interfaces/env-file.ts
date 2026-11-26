export interface EnvFile {
  /** Absolute path of the file (the global ~/.code-context/.env unless overridden). */
  path: string;
  /** Raw map of every key present in the file (managed + unmanaged). */
  values: Record<string, string>;
}
