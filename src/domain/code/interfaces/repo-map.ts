export interface FileScore {
  path: string;
  language: string;
  score: number;
  symbols: Array<{ name: string; kind: string; signature: string }>;
  layer: string;
  complexity: string;
  isEntryPoint: boolean;
}
