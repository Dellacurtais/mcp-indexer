import { Database } from '../types.js';

export type DB = InstanceType<typeof Database>;

export interface PathAlias {
  prefix: string;
  targets: string[];
}
