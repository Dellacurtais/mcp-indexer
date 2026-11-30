export type Extractor = ((
  input: string[],
  options: { pooling: 'mean' | 'cls'; normalize: boolean },
) => Promise<{ tolist(): number[][] }>) & { dispose(): Promise<unknown> };
