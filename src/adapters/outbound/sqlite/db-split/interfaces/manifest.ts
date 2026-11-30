/**
 * Copy manifest for the tiered-hybrid DB split (plan §8.4).
 *
 * Lists the project-scoped tables to move into a project's own DB, in
 * dependency order (parents before children). P2 ships the INDEX class only;
 * SESSION/SCOPE classes are added in P3. Every table here is filtered by a
 * direct `project_id` column. The copy engine tolerates a missing table/column
 * (partial schemas) the same way `projects.clearData` does.
 *
 * Because both DBs are built from the SAME schema (see project-schema.ts), the
 * copy is `INSERT INTO main.t SELECT <cols> FROM legacy.t WHERE project_id=?`
 * with identical column sets — `id` is preserved verbatim.
 */
export type SplitClass = 'INDEX' | 'FEATURE';

export interface ManifestEntry {
  table: string;
  cls: SplitClass;
  /**
   * WHERE clause used to select THIS project's rows from the ATTACHed central
   * DB (aliased `legacy`). Uses the named param `@pid`. Defaults to
   * `project_id = @pid` (direct project-scoped tables). Child/filtered tables
   * pass a custom clause (e.g. a `collection_id IN (SELECT … FROM legacy.…)`
   * subquery, or a `kind='studio' AND project_id=@pid` filter for hybrids).
   */
  where?: string;
}
