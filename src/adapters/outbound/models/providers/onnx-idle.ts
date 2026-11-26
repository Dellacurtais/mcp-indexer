import { DEFAULT_ONNX_IDLE_TTL_MS } from './constants/onnx-idle.js';
export { DEFAULT_ONNX_IDLE_TTL_MS } from './constants/onnx-idle.js';

export function resolveOnnxIdleTtlMs(explicit?: number): number {
  if (explicit !== undefined && Number.isFinite(explicit) && explicit >= 0) return explicit;
  const raw = Number(process.env.MCP_ONNX_IDLE_TTL_MS);
  if (Number.isFinite(raw) && raw >= 0) return raw;
  return DEFAULT_ONNX_IDLE_TTL_MS;
}
