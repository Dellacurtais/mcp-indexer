/** Minimal shape of the transformers.js feature-extraction pipeline. */
export type FeatureExtractor = ((
  texts: string[],
  opts: { pooling: 'mean'; normalize: boolean },
) => Promise<{ tolist: () => number[][] }>) & {
  /** Releases the underlying ONNX session(s) — native memory returns to the OS. */
  dispose(): Promise<unknown>;
};
