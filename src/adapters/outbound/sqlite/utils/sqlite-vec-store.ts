/**
 * Default on-disk location for the vectors DB when the admin config doesn't
 * pin a `path`. Co-locates beside the main index DB (MCP_INDEX_DB) so a
 * project's data and its vectors live together; falls back to the user's
 * ~/.code-context dir.
 */
export function defaultSqliteVecPath(): string {
  const indexDb = process.env.MCP_INDEX_DB;
  if (indexDb) {
    const slash = Math.max(indexDb.lastIndexOf('/'), indexDb.lastIndexOf('\\'));
    const dir = slash >= 0 ? indexDb.slice(0, slash) : '.';
    return `${dir}/vectors-sqlite-vec.db`;
  }
  const home = process.env.HOME ?? process.env.USERPROFILE ?? '.';
  return `${home}/.code-context/vectors-sqlite-vec.db`;
}
