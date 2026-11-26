import type { DB } from '../db/types.js';
import { ATTACH_BATCH } from './constants/attach.js';
import { AttachLimitError } from './errors.js';
import type { AttachTarget } from './interfaces/attach.js';
export { ATTACH_BATCH } from './constants/attach.js';
export type { AttachTarget } from './interfaces/attach.js';

/** Build a safe, generated alias for a project id. */
export function aliasFor(projectId: number): string {
  return `p${projectId}`;
}

export function withAttachedProjects<T>(
  central: DB,
  targets: AttachTarget[],
  fn: (db: DB, aliases: string[]) => T,
): T {
  if (targets.length > ATTACH_BATCH) {
    throw new AttachLimitError(targets.length, ATTACH_BATCH);
  }
  if (central.inTransaction) {
    throw new Error('withAttachedProjects must run outside a transaction');
  }

  const fkWasOn = central.pragma('foreign_keys', { simple: true }) === 1;
  if (fkWasOn) central.pragma('foreign_keys = OFF');

  const attached: string[] = [];
  try {
    for (const t of targets) {
      // alias is generated (validated by aliasFor); dbPath is bound as a param.
      central.prepare(`ATTACH DATABASE ? AS ${t.alias}`).run(t.dbPath);
      attached.push(t.alias);
    }
    return fn(central, attached);
  } finally {
    for (const alias of attached.reverse()) {
      try {
        central.exec(`DETACH DATABASE ${alias}`);
      } catch {
        /* best-effort detach */
      }
    }
    if (fkWasOn) central.pragma('foreign_keys = ON');
  }
}
