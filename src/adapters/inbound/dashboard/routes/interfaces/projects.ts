import { type ProgressEvent } from '../../child-runner.js';

// ─── per-run event fan-out ────────────────────────────────────────────────────
export type Listener = (ev: ProgressEvent) => void;
