import { type TreeSitterResult } from '../tree-sitter/index.js';

export interface TreeSitterDispatch {
  extract(filePath: string, content: string): Promise<TreeSitterResult>;
  dispose(): void;
}
