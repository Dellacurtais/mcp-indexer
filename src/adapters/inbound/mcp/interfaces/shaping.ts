import { type ToolOutputCapLevel } from '../output/runner/output-caps.js';

export interface ShapeOptions {
  level?: ToolOutputCapLevel;
  /** Injected as `project_name` when a tool declares that input and the caller omits it. */
  projectName?: string;
  allowlist?: readonly string[];
}
