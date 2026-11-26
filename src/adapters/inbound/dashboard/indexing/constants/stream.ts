export const INDEX_EVENT_LIMIT = 64;
export const INDEX_HEARTBEAT_MS = 15000;
export const COMPLETED_RUN_RETENTION_MS = 60000;
export const EVENT_STREAM_HEADERS = {
  'Content-Type': 'text/event-stream',
  'Cache-Control': 'no-cache, no-transform',
  Connection: 'keep-alive',
};
