// Each stored entity includes the content hash of its source file.
export const COVERAGE_COUNTS = `
  SELECT v.kind, count(*) AS n FROM vectors v
  LEFT JOIN symbols s ON v.kind IN ('symbol','symbol_body') AND s.project_id=@project AND s.id=CAST(substr(v.entity,3) AS INTEGER)
  JOIN files f ON f.project_id=@project AND f.id=CASE WHEN v.kind='file' THEN CAST(substr(v.entity,3) AS INTEGER) ELSE s.file_id END
  WHERE v.entity=(CASE WHEN v.kind='file' THEN 'f:'||f.id ELSE 's:'||s.id END)||'@'||f.content_hash
  GROUP BY v.kind`;
export const COVERAGE_VECTORS =
  "SELECT DISTINCT kind,entity FROM rag_items WHERE gen=@generation AND kind IN ('file','symbol','symbol_body')";
