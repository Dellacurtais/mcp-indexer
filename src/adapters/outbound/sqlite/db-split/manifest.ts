import { FEATURE_TABLES, INDEX_TABLES, PID } from './constants/manifest.js';
import type { ManifestEntry, SplitClass } from './interfaces/manifest.js';
export { FEATURE_TABLES, INDEX_TABLES } from './constants/manifest.js';
export type { ManifestEntry, SplitClass } from './interfaces/manifest.js';

/** The default WHERE for a manifest entry (direct project_id) unless overridden. */
export function entryWhere(e: ManifestEntry): string {
  return e.where ?? PID;
}

/** The set of classes a given split run copies. INDEX always; FEATURE on R1+. */
export function manifestFor(classes: SplitClass[]): ManifestEntry[] {
  const all = [...INDEX_TABLES, ...FEATURE_TABLES];
  return all.filter((e) => classes.includes(e.cls));
}
