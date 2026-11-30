export interface IndexProgressView {
  phase: string;
  counter: string;
  current: number;
  total?: number;
  lines: string[];
  stream?: EventSource;
}
