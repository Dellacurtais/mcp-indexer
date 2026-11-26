export interface EmbeddingResponse {
  data: { index: number; embedding: number[] }[];
}
export interface RerankingResponse {
  results: { index: number }[];
}
