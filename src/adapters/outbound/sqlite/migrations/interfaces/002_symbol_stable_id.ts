import type DatabaseConstructor from 'better-sqlite3';

export type DB = InstanceType<typeof DatabaseConstructor>;

export interface SymbolRow {
  id: number;
  project_id: number;
  file_path: string;
  name: string;
  kind: string;
  parent: string | null;
  signature: string;
}
