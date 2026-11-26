export interface ArchFile {
  path: string;
  layer: string;
  is_entry_point: number;
}

export interface ArchInput {
  projectName: string;
  summary?: string | null;
  files: ArchFile[];
  hubs: Array<{ path: string; dependents: number }>;
  cycles: Array<{ path_a: string; path_b: string }>;
}
