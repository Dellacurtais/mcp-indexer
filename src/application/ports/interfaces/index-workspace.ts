export interface WorkspaceIndex {
  readonly name: string;
  readonly root: string;
  refresh(
    progress: (done: number, total: number) => void,
  ): Promise<{ files: number; semantic: { embedded: number } | null }>;
  watch(): { stopAll(): Promise<void> };
  close(): Promise<void>;
}
export interface IndexObserver {
  started(name: string, root: string): void;
  embedded(done: number, total: number): void;
  indexed(files: number, embeddings: number): void;
  watching(): void;
}
export interface IndexWorkspaceActions {
  execute(
    root: string,
    options: { noEmbeddings?: boolean; signal?: AbortSignal },
    observer: IndexObserver,
  ): Promise<void>;
}
