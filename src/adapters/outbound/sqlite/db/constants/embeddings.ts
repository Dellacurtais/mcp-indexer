// SQLite's bind-parameter limit (999 on older builds; 32766 on newer). The
// embed-backfill hash-gate passes one id per file/symbol, so on a large repo a
// single `IN (...)` would overflow it ("too many SQL variables"). Batch under
// the lowest limit, mirroring vectors.ts.
export const IN_CHUNK = 900;
