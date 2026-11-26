import type DatabaseConstructor from 'better-sqlite3';

export type DB = InstanceType<typeof DatabaseConstructor>;

export interface Migration {
  version: number;
  name: string;
  up(db: DB): void;
}
