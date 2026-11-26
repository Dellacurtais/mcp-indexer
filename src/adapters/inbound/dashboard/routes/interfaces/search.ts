export interface SearchHit {
  type: 'file' | 'symbol';
  score: number;
  data: Record<string, unknown>;
}
