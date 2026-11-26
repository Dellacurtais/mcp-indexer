export function generationTable(id: number): string {
  if (!Number.isSafeInteger(id) || id <= 0) throw Error('Invalid generation id');
  return 'rag_vec_' + id;
}
