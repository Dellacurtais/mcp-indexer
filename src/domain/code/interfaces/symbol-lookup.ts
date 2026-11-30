export interface FindSymbolOptions {
  filePath?: string;
  kind?: string;
}

export interface FindSymbolsOptions extends FindSymbolOptions {
  limit?: number;
}
