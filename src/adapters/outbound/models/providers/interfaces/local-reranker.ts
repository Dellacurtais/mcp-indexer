/** Minimal shape of the transformers.js tokenizer call we rely on. */
export type Tokenizer = (
  texts: string[],
  opts: { text_pair: string[]; padding: boolean; truncation: boolean },
) => Record<string, unknown>;

/** Minimal shape of the sequence-classification model call. */
export type SeqClassModel = ((inputs: Record<string, unknown>) => Promise<{
  logits: { tolist: () => number[][] };
}>) & {
  /** Releases the underlying ONNX session(s). The tokenizer is plain JS (GC). */
  dispose(): Promise<unknown>;
};

export interface CrossEncoder {
  tokenizer: Tokenizer;
  model: SeqClassModel;
}
