export const TABLE = 'vectors';

/** Filter for a project's movable vectors: CODE vectors only (namespace
 *  `code:<name>`). Snapshot vectors (namespace-less) stay central — their
 *  upsert/search/delete carry no `code:` namespace, so the routing facade
 *  always sends them to the central store; moving them would orphan a live
 *  pointer. Doc vectors (`docs:*`, no project_name) are excluded by both terms. */
export const CODE_VECTOR_WHERE = "project_name = ? AND namespace LIKE 'code:%'";
